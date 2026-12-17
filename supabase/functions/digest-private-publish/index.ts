import { createRemoteJWKSet, jwtVerify } from "npm:jose@6";
const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer+"/.well-known/jwks"));
const repo = "qliugithub/plant-epigenomics-weekly-digest";
Deno.serve(async req => {
 if(req.method!=="POST") return new Response(null,{status:405});
 try {
   const {payload:p}=await jwtVerify((req.headers.get("authorization")||"").replace(/^Bearer /,""),keys,
     {issuer,audience:"digest-private-publish",algorithms:["RS256"],requiredClaims:["exp","iat"],maxTokenAge:"5m"});
   if(p.repository!==repo || p.ref!=="refs/heads/main" || p.repository_owner_id!=="22570997" ||
      p.workflow_ref!==repo+"/.github/workflows/weekly.yml@refs/heads/main" ||
      !["schedule","workflow_dispatch","push"].includes(String(p.event_name))) throw Error();
 }catch{return new Response(null,{status:403});}
 const rows=await req.json();
 if(!Array.isArray(rows)||!rows.length||rows.length>200||rows.some(x=>!/^paper-[a-f0-9]{16}$/.test(x.id)||x.payload?.origin!=="literature"))return new Response(null,{status:400});
 const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const res=await fetch(Deno.env.get("SUPABASE_URL")+"/rest/v1/digest_sections",{
 method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"resolution=ignore-duplicates,return=minimal"},
 body:JSON.stringify(rows.map(({id,payload})=>({id,payload})))});
 return new Response(null,{status:res.ok?204:502});
});