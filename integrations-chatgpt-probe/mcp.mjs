import {createMcpHandler,McpServer} from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import {connection,overview,listTasks} from './fixtures.mjs';
const annotations={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
function result(data){
 return {content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data};
}
export function buildServer(){
 const server=new McpServer({name:'basecamp-chatgpt-alpha',version:'12.4.0'},{
  instructions:'This server is an isolated Basecamp integration test. All outputs are fictional, dated sample records. Never describe them as the user’s data or the current day. No real accounts are linked and no tool can perform updates.'
 });
 server.registerTool('basecamp_demo_connection',{
  title:'Check Basecamp sample connection',
  description:'Check connectivity to the isolated synthetic Basecamp Alpha. Does not connect or identify any user.',
  inputSchema:z.strictObject({}),annotations
 },async()=>result(connection()));
 server.registerTool('basecamp_demo_overview',{
  title:'Read synthetic planner overview',
  description:'Return the fictional sample planner overview for the selected section. The sample date is fixed, not today. No user data.',
  inputSchema:z.strictObject({section:z.enum(['all','life','fitness','nutrition'])}),annotations
 },async({section})=>result(overview(section)));
 server.registerTool('basecamp_demo_tasks',{
  title:'List synthetic tasks',
  description:'List invented task records from the fixed sample planner, optionally filtered by the exact task state. Cannot create, edit or complete tasks.',
  inputSchema:z.strictObject({state:z.enum(['all','open','completed'])}),annotations
 },async({state})=>result(listTasks(state)));
 return server;
}
// Fresh server per request; the SDK negotiates new and legacy MCP protocol
// versions. No storage, sessions, user token, or provider calls.
export const handler=createMcpHandler(buildServer,{legacy:'stateless',responseMode:'json'});
