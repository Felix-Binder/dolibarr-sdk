import { test } from 'node:test';
import { connect, needsWrites } from './env.ts';
import { checkEveryEndpoint } from './full/run.ts';

test('every endpoint answers successfully', { skip: needsWrites }, (t) => checkEveryEndpoint(t, connect()));
