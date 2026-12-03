import {createClient} from "npm:@supabase/supabase-js@2.49.8";
import {createRemoteJWKSet,jwtVerify} from "npm:jose@6.1.0";

const bot = "9195904995";
const issuer = "https://oauth.telegram.org";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks.json"));
const origin = "https://albertinisuel.github.io";
const headers = {"Access-Control-Allow-Origin":origin, "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
const reply = (status:number, body:object) => new Response(JSON.stringify(body),{status,headers});
const hex = "e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d";
const miniKey = crypto.subtle.importKey("raw",Uint8Array.from(hex.match(/../g)!,x=>parseInt(x,16)),"Ed25519",false,["verify"]);

async function mini(data:string) {
  const fields = new Map<string,string>();
  for (const pair of data.split("&")) {
    const i=pair.indexOf("=");
    if(i<1) throw Error();
    const k=decodeURIComponent(pair.slice(0,i));
    if(fields.has(k)) throw Error();
    fields.set(k,decodeURIComponent(pair.slice(i+1)));
  }
  const sig=fields.get("signature") || "";
  fields.delete("signature"); fields.delete("hash");
  const signed=bot+":WebAppData\n"+Array.from(fields.keys()).sort().map(k=>k+"="+fields.get(k)).join("\n");
  const bytes=Uint8Array.from(atob(sig.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
  if(!await crypto.subtle.verify("Ed25519",await miniKey,bytes,new TextEncoder().encode(signed))) throw Error();
  const age=Date.now()/1000-Number(fields.get("auth_date"));
  if(!Number.isFinite(age)||age < -60||age>86400) throw Error();
  return JSON.parse(fields.get("user") || "null");
}
async function website(token:string) {
  const {payload:p}=await jwtVerify(token,keys,{issuer,audience:bot,algorithms:["RS256","ES256"],requiredClaims:["exp","iat","id"],maxTokenAge:"10m"});
  if(p.aud!==bot && !(Array.isArray(p.aud)&&p.aud.length===1&&p.aud[0]===bot)) throw Error();
  return {id:p.id,first_name:p.given_name ?? p.name,last_name:p.family_name,username:p.preferred_username,photo_url:p.picture};
}
Deno.serve(async req=>{
  if(req.headers.has("origin") && req.headers.get("origin")!==origin) return reply(403,{error:"origin"});
  if(req.method==="OPTIONS") return new Response(null,{status:204,headers});
  if(req.method!=="POST") return reply(405,{error:"method"});
  let player;
  try {
    const {initData,idToken}=await req.json();
    if(typeof initData==="string" && initData.length<=8192 && !idToken) player=await mini(initData);
    else if(typeof idToken==="string" && idToken.length<=16384 && !initData) player=await website(idToken);
    if(!player || !/^[1-9]\d*$/.test(String(player.id)) || !Number.isSafeInteger(Number(player.id))) throw Error();
  } catch {return reply(401,{error:"bad_signature"});}
  const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
  const id=String(player.id), email="telegram-"+id+"@noreply.albertinisuel.github.io";
  const profile={name:[player.first_name,player.last_name].filter(Boolean).join(" "),preferred_username:player.username??null,picture:player.photo_url??null};
  async function lookup(){
    const {data,error}=await admin.rpc("telegram_user_lookup",{p_telegram_id:id});
    if(error) throw error;
    return data;
  }
  try {
    let owner=await lookup();
    if(!owner){
      const result=await admin.auth.admin.createUser({email,email_confirm:true,app_metadata:{telegram_id:id},user_metadata:profile});
      owner=result.data.user?.id ?? await lookup();
      if(!owner) throw Error();
    }
    const {data,error}=await admin.auth.admin.updateUserById(owner,{user_metadata:profile});
    if(error || data.user?.app_metadata.telegram_id!==id || !data.user.email) throw Error();
    const link=await admin.auth.admin.generateLink({type:"magiclink",email:data.user.email});
    if(link.error || link.data.user.id!==owner) throw Error();
    return reply(200,{token_hash:link.data.properties.hashed_token});
  } catch {return reply(500,{error:"session_failed",detail:"Could not establish player session"});}
});