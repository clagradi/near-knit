/** Read-only loopback demo. No order system, credentials or uploads. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.json':'application/json','.png':'image/png'};
export function serve(port = 0) {
  const app=createServer(async (req,res)=>{
    try{
      const url=new URL(req.url,'http://127.0.0.1');
      const path=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1));
      if(!['GET','HEAD'].includes(req.method)||!/^[\w-]+(?:\/[\w-]+)*\.[a-z0-9]+$/i.test(path)||!types[extname(path)]||
        !/^(?:[\w-]+\.(?:mjs|html|css|json|svg)|assets\/|evidence\/|eval\/artifacts\/engine\/)/.test(path))throw Error();
      const bytes=await readFile(new URL('./'+path,import.meta.url));
      res.writeHead(200,{'Content-Type':types[extname(path)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      res.end(req.method==='HEAD'?undefined:bytes);
    } catch {res.writeHead(404,{'Content-Type':'text/plain'});res.end('Not found');}
  });
  return new Promise((resolve,reject)=>app.once('error',reject).listen(port,'127.0.0.1',()=>resolve(app)));
}
if(import.meta.main) {
  const server=await serve(Number(process.env.PORT??4608));
  console.log('Demo on http://127.0.0.1:'+server.address().port);
}
