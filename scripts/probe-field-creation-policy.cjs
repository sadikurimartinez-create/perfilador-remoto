'use strict';
const fs=require('fs'),ts=require('typescript');const source=fs.readFileSync('src/utils/platformOperatorPolicy.ts','utf8'),compiled=ts.transpileModule(source,{compilerOptions:{target:9,module:1}}).outputText;
const moduleValue={exports:{}};Function('require','module','exports',compiled)(require,moduleValue,moduleValue.exports);
if(!process.env.PLATFORM_OPERATOR_ROLES)throw Error('FIELD_OPERATOR_POLICY_CONFIGURATION_MISSING');
const policy=moduleValue.exports,enabled=role=>policy.hasPlatformOperation({institutionalUserId:'SYNTHETIC_POLICY_CHECK',username:'SYNTHETIC_POLICY_CHECK',role},'WRITE');
const result={status:'FIELD_OPERATOR_POLICY_PROBE_PASSED',userOperatorEnabled:enabled('USER'),adminOperatorEnabled:enabled('ADMIN'),superAdminOperatorEnabled:enabled('SUPER_ADMIN'),institutionalDataRead:false,permissionsChanged:false};
console.log(JSON.stringify(result));
