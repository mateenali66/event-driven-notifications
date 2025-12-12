#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { NotificationStack } from './notification-stack';

const app = new cdk.App();

const env = app.node.tryGetContext('env') || 'dev';

new NotificationStack(app, `NotificationStack-${env}`, {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || 'us-east-1',
  },
  environment: env,
});
