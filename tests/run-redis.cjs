const path=require('node:path');
const {spawnSync}=require('node:child_process');
if(!process.env.TEST_REDIS_URL){
  console.error('Set TEST_REDIS_URL to a Redis instance before running the Redis integration tests.');
  process.exitCode=1;
}else{
  const result=spawnSync(process.execPath,['--test',path.join(__dirname,'redis.test.cjs')],{stdio:'inherit',env:process.env});
  process.exitCode=result.status||0;
}
