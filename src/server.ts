import {authorize,limiter} from './auth.ts';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {PaymentEngine} from './engine.ts';
import pg from 'pg';
import {PostgresEngine} from './postgres.ts';
const secret=process.env.JWT_SECRET;
if(!secret||Buffer.byteLength(secret)<32)throw Error('JWT_SECRET must be at least 32 bytes');
const allow=limiter();
const engine=process.env.DATABASE_URL ? new PostgresEngine(new pg.Pool({connectionString:process.env.DATABASE_URL})) : new PaymentEngine();
createServer(async(req,res)=>{
 const send=(status:number,data:unknown)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
 if(!allow(req.socket.remoteAddress??'unknown'))return send(429,{error:'RATE_LIMITED'});
 try {
 const path=new URL(req.url ?? '/', 'http://localhost').pathname;
 if(req.method==='GET' && path==='/'){const html=await readFile(new URL('../public/index.html',import.meta.url));res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(html);}
 if(req.method==='GET' && path==='/health') return send(200,{status:'ok',mode:'simulation'});
 const access=authorize(req.headers.authorization,secret,req.method!=='GET');
 if(access!==200)return send(access,{error:access===401?'UNAUTHORIZED':'FORBIDDEN'});
 if(req.method==='GET' && path==='/payments') return send(200,await engine.list());
 if(req.method==='GET' && path==='/ledger') return send(200,await engine.entries());
 if(req.method==='GET' && path==='/reconciliation') return send(200,await engine.reconcile());
 if(req.method==='POST' && path==='/payments'){
 if(!req.headers['content-type']?.toLowerCase().startsWith('application/json'))return send(415,{error:'UNSUPPORTED_MEDIA_TYPE'});
 let body=''; for await(const chunk of req){body+=chunk.toString();if(body.length>8192)return send(413,{error:'PAYLOAD_TOO_LARGE'});}
 const input=JSON.parse(body); if(!input || typeof input!=='object')return send(400,{error:'INVALID_INPUT'});
 return send(200,await engine.create(req.headers['idempotency-key'] as string,input.amount,input.currency));
 }
 return send(404,{error:'NOT_FOUND'});
 }catch(e){const code=e instanceof Error?e.message:'';return send(code==='IDEMPOTENCY_CONFLICT'?409:code==='INVALID_INPUT'||e instanceof SyntaxError?400:500,{error:code==='IDEMPOTENCY_CONFLICT'?code:code==='INVALID_INPUT'||e instanceof SyntaxError?'INVALID_INPUT':'INTERNAL_ERROR'});}
}).listen(3000,'127.0.0.1',()=>console.log('PayGrid sandbox: http://127.0.0.1:3000'));
