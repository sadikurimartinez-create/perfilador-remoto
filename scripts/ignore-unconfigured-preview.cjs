'use strict';
// A preview without its own permission policy is not a usable test environment.
// Cancel it explicitly; production and configured previews retain every build probe.
const skip=process.env.VERCEL_ENV==='preview'&&!process.env.PLATFORM_OPERATOR_ROLES?.trim();
console.log(JSON.stringify({status:skip?'PREVIEW_CANCELED_CONFIGURATION_REQUIRED':'CONTINUE_GOVERNED_BUILD',requiredConfiguration:skip?'PLATFORM_OPERATOR_ROLES':null}));
process.exit(skip?0:1);
