/* Job-alert source attribution without ?src= in the address bar. */
(function(){
  var KEY="sjusa_alert";
  function read(){ try{ return JSON.parse(sessionStorage.getItem(KEY)||"{}")||{}; }catch(e){ return {}; } }
  function write(rec){ try{ sessionStorage.setItem(KEY, JSON.stringify(rec)); }catch(e){} }
  function cleanSrc(s){ return String(s||"").toLowerCase().replace(/[^a-z0-9_.:/-]/g,"").slice(0,80); }
  function alertPath(p){ return String(p||"").replace(/\/+$/,"") === "/alerts"; }
  document.addEventListener("click", function(e){
    var a=e.target && e.target.closest && e.target.closest("a[href]");
    if(!a) return;
    var path="";
    try{ path=new URL(a.getAttribute("href"), location.origin).pathname; }catch(x){ return; }
    if(!alertPath(path)) return;
    var rec=read();
    rec.pref=rec.pref||{};
    var src=a.getAttribute("data-alert-src");
    if(src) rec.src=cleanSrc(src);
    ["dept","loc","remote","kw"].forEach(function(k){
      var v=a.getAttribute("data-alert-"+k);
      if(v) rec.pref[k]=v;
    });
    write(rec);
  }, true);
  if(!alertPath(location.pathname)) return;
  var u=new URL(location.href);
  var q=u.searchParams;
  var rec=read();
  rec.pref=rec.pref||{};
  rec.utm=rec.utm||{};
  if(q.get("src")) rec.src=cleanSrc(q.get("src"));
  else if(q.get("utm_source") && !rec.src) rec.src=cleanSrc(q.get("utm_source"));
  q.forEach(function(v,k){ if(/^utm_/i.test(k)) rec.utm[k]=String(v).slice(0,120); });
  ["dept","loc","remote","kw"].forEach(function(k){ if(q.get(k)) rec.pref[k]=q.get(k); });
  if(!rec.src){
    try{
      var r=document.referrer?new URL(document.referrer):null;
      if(r && r.origin===location.origin){
        var p=r.pathname.replace(/\/+$/,"")||"/";
        rec.src=p==="/"?"home":("ref:"+p);
      }
    }catch(e){}
  }
  write(rec);
  var drop=[];
  q.forEach(function(_,k){ if(k==="src"||/^utm_/i.test(k)||k==="dept"||k==="loc"||k==="remote"||k==="kw") drop.push(k); });
  if(drop.length){
    drop.forEach(function(k){ q.delete(k); });
    history.replaceState(null,"",u.pathname+(q.toString()?"?"+q.toString():"")+u.hash);
  }
  function fill(){
    var f=document.querySelector("form[action='/api/alerts/subscribe']");
    if(!f) return;
    var h=f.querySelector("input[name='src']");
    if(h && rec.src) h.value=rec.src;
    var p=rec.pref||{};
    if(p.kw && f.keywords && !f.keywords.value) f.keywords.value=p.kw;
    if(p.loc && f.locations && !f.locations.value) f.locations.value=p.loc;
    if(p.dept){
      var box=f.querySelector('input[name="depts"][value="'+String(p.dept).replace(/"/g,"")+'"]');
      if(box) box.checked=true;
    }
    if(p.remote==="1"){
      var inc=f.querySelector('input[name="include_remote"]');
      if(inc) inc.checked=true;
    }
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", fill);
  else fill();
})();
