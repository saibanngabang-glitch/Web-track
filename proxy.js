// Minimal proxy that keeps your Brave Search API key off the browser.
// Run: BRAVE_KEY=your_key ORIGIN=http://localhost:8080 node proxy.js   (Node 18+)
const http=require("http"),KEY=process.env.BRAVE_KEY,ORIGIN=process.env.ORIGIN||"*";
http.createServer(async(req,res)=>{
  res.setHeader("Access-Control-Allow-Origin",ORIGIN);res.setHeader("Content-Type","application/json");
  const q=new URL(req.url,"http://x").searchParams.get("q");
  if(!q||!KEY){res.writeHead(400);return res.end(JSON.stringify({error:{message:!KEY?"BRAVE_KEY not set":"missing q"}}))}
  try{const r=await fetch("https://api.search.brave.com/res/v1/web/search?count=20&q="+encodeURIComponent(q),{headers:{"X-Subscription-Token":KEY,Accept:"application/json"}});
    res.writeHead(r.status);res.end(await r.text())}
  catch(e){res.writeHead(502);res.end(JSON.stringify({error:{message:e.message}}))}
}).listen(8787,()=>console.log("proxy on :8787"));
