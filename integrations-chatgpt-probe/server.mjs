import {createProbeServer} from './http.mjs';
import {handler} from './mcp.mjs';
const port=Number(process.env.PORT||8080);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
const cloud=!!process.env.K_SERVICE;
// Cloud Run uses an exact configured public hostname. A private staging
// deployment cannot expose real data; if no hostname is configured, all
// public-host requests fail closed until the deploy script sets it.
const host=process.env.MCP_PUBLIC_HOST||'127.0.0.1:'+port;
if(cloud&&process.env.MCP_PUBLIC_HOST&&!/^[a-z0-9][a-z0-9.-]*\.run\.app$/.test(host))throw Error('Invalid Cloud Run hostname');
const server=createProbeServer({handler,host,scheme:process.env.MCP_PUBLIC_HOST?'https':'http'});
server.listen(port,cloud?'0.0.0.0':'127.0.0.1',()=>console.log('Basecamp 12.4.0 synthetic MCP ready'));
process.on('SIGTERM',()=>server.close(()=>process.exit(0)));
