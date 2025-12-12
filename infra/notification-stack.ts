import * as cdk from 'aws-cdk-lib';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as lambdaNode from 'aws-cdk-lib/aws-lambda-nodejs';
import * as lambdaEvents from 'aws-cdk-lib/aws-lambda-event-sources';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';
import * as path from 'path';

interface NotificationStackProps extends cdk.StackProps {
  environment: string;
}

export class NotificationStack extends cdk.Stack {
  public readonly notificationQueue: sqs.Queue;
  public readonly dlq: sqs.Queue;
  public readonly notificationTopic: sns.Topic;

  constructor(scope: Construct, id: string, props: NotificationStackProps) {
    super(scope, id, props);

    const isProd = props.environment === 'prod';

    // Dead Letter Queue - where failed messages go to die (or get investigated)
    this.dlq = new sqs.Queue(this, 'NotificationDLQ', {
      queueName: `notification-dlq-${props.environment}`,
      retentionPeriod: cdk.Duration.days(14),  // keep for 2 weeks so we can debug
      // TODO: add cloudwatch alarm when messages hit DLQ
    });

    // Main notification queue
    // Using pretty aggressive retry settings here - most transient failures
    // should resolve within a few attempts
    this.notificationQueue = new sqs.Queue(this, 'NotificationQueue', {
      queueName: `notification-queue-${props.environment}`,
      visibilityTimeout: cdk.Duration.seconds(60),  // give lambda enough time
      retentionPeriod: cdk.Duration.days(4),
      deadLetterQueue: {
        queue: this.dlq,
        maxReceiveCount: 3,  // 3 strikes and you're out
      },
    });

    // SNS topic for fan-out if we need it later
    // Useful if we want to trigger multiple consumers or add analytics
    this.notificationTopic = new sns.Topic(this, 'NotificationTopic', {
      topicName: `notification-topic-${props.environment}`,
      displayName: 'Notification Events',
    });

    // Wire SNS -> SQS
    // this lets us add more subscribers later without changing producers
    new sns.Subscription(this, 'QueueSubscription', {
      topic: this.notificationTopic,
      protocol: sns.SubscriptionProtocol.SQS,
      endpoint: this.notificationQueue.queueArn,
      rawMessageDelivery: true,  // skip the SNS envelope, cleaner payloads
    });

    // Allow SNS to send to our queue
    this.notificationQueue.addToResourcePolicy(new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      principals: [new iam.ServicePrincipal('sns.amazonaws.com')],
      actions: ['sqs:SendMessage'],
      resources: [this.notificationQueue.queueArn],
      conditions: {
        ArnEquals: {
          'aws:SourceArn': this.notificationTopic.topicArn,
        },
      },
    }));

    // === Lambda: Main notification processor ===
    const processorFn = new lambdaNode.NodejsFunction(this, 'NotificationProcessor', {
      functionName: `notification-processor-${props.environment}`,
      entry: path.join(__dirname, '../src/handlers/processor.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      architecture: lambda.Architecture.ARM_64,  // cheaper and faster
      memorySize: 256,
      timeout: cdk.Duration.seconds(30),
      environment: {
        NODE_ENV: props.environment,
        // we'll inject these via secrets manager in prod
        // for now just hardcoding placeholders
        SENDGRID_API_KEY: 'placeholder',
        TWILIO_ACCOUNT_SID: 'placeholder',
        TWILIO_AUTH_TOKEN: 'placeholder',
      },
      bundling: {
        minify: isProd,
        sourceMap: !isProd,
        externalModules: ['@aws-sdk/*'],  // use lambda's built-in SDK
      },
      logRetention: logs.RetentionDays.TWO_WEEKS,
    });

    // Processor needs to be able to send emails/SMS
    processorFn.addToRolePolicy(new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      actions: [
        'ses:SendEmail',
        'ses:SendRawEmail',
        'sns:Publish',  // for SMS via SNS
      ],
      resources: ['*'],  // TODO: lock this down to specific resources
    }));

    // Hook up SQS -> Lambda
    processorFn.addEventSource(new lambdaEvents.SqsEventSource(this.notificationQueue, {
      batchSize: 10,
      maxBatchingWindow: cdk.Duration.seconds(5),
      reportBatchItemFailures: true,  // partial batch failure support
    }));

    // === Lambda: DLQ processor (for alerting/reprocessing) ===
    const dlqProcessorFn = new lambdaNode.NodejsFunction(this, 'DLQProcessor', {
      functionName: `notification-dlq-processor-${props.environment}`,
      entry: path.join(__dirname, '../src/handlers/dlq-processor.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_20_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 128,
      timeout: cdk.Duration.seconds(30),
      environment: {
        NODE_ENV: props.environment,
        SLACK_WEBHOOK_URL: 'placeholder',  // alert channel
      },
      bundling: {
        minify: isProd,
        sourceMap: !isProd,
        externalModules: ['@aws-sdk/*'],
      },
      logRetention: logs.RetentionDays.ONE_MONTH,
    });

    dlqProcessorFn.addEventSource(new lambdaEvents.SqsEventSource(this.dlq, {
      batchSize: 1,  // process DLQ messages one at a time
    }));

    // === API Gateway for sending notifications (optional) ===
    // Skipping this for now - can add later if we want HTTP ingestion
    // Most use cases will publish directly to SNS from other services

    // Outputs
    new cdk.CfnOutput(this, 'QueueUrl', {
      value: this.notificationQueue.queueUrl,
      description: 'Notification Queue URL',
    });

    new cdk.CfnOutput(this, 'TopicArn', {
      value: this.notificationTopic.topicArn,
      description: 'Notification Topic ARN - publish here to send notifications',
    });

    new cdk.CfnOutput(this, 'DLQUrl', {
      value: this.dlq.queueUrl,
      description: 'Dead Letter Queue URL',
    });
  }
}
