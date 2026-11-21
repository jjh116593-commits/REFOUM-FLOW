'use strict';
console.warn('인증 없는 개발 데모입니다. 실제 환자정보를 입력하지 마세요.');process.env.APP_MODE='demo';process.env.HOST||='127.0.0.1';require('../server/server.cjs').main().catch(e=>{console.error(e.message);process.exitCode=1;});
