const $=id=>document.getElementById(id);
const status=t=>{$('cloudStatus').textContent=t;$('cloudToggle').textContent='☁ '+t;};
$('cloudToggle').onclick=()=>{$('cloudPanel').hidden=!$('cloudPanel').hidden;};
const config=window.FIREBASE_CONFIG;
async function boot(){
 if(!config?.apiKey||config.apiKey==='YOUR_API_KEY'){status('尚未設定 Firebase');return;}
 const base='https://www.gstatic.com/firebasejs/13.5.1/';
 const [app,authMod,fs]=await Promise.all(['firebase-app.js','firebase-auth.js','firebase-firestore.js'].map(x=>import(base+x)));
 const instance=app.initializeApp(config),auth=authMod.getAuth(instance),store=fs.getFirestore(instance);
 let ref=null,rev=null,baseline=null,timer=null,working=false,blocked=true,applying=false,epoch=0;
 const read=()=>window.studyData.read();
 const get=()=>fs.getDocFromServer(ref);
 function apply(raw){applying=true;try{window.studyData.apply(raw)}finally{applying=false}baseline=read();}
 function schedule(){if(!ref||blocked||applying)return;clearTimeout(timer);timer=setTimeout(()=>sync(),900);}
 window.studyCloud={changed:schedule};
 async function sync(){if(!ref||blocked||working||read()===baseline)return;await push(false);}
 async function push(force){if(!ref||working||(!force&&blocked))return;const own=epoch,target=ref,raw=read();if(new TextEncoder().encode(raw).length>900000){status('資料過大，請匯出備份');return;}working=true;try{
  const next=await fs.runTransaction(store,async tx=>{const snap=await tx.get(target),r=snap.exists()?snap.data().rev:0;if(!force&&r!==rev)throw Error('CONFLICT');if(force&&r!==rev)throw Error('CONFLICT');tx.set(target,{payload:raw,rev:r+1,updatedAt:fs.serverTimestamp()});return r+1;});
  if(own!==epoch)return;rev=next;baseline=raw;blocked=false;status('已同步');
 }catch(e){if(own!==epoch)return;blocked=true;status(e.message==='CONFLICT'?'進度衝突，請選擇版本':'同步失敗，資料仍在本機');$('cloudPanel').hidden=false;}finally{working=false;if(own===epoch&&!blocked&&read()!==baseline)schedule();}}
 async function pull(manual=false){if(!ref||working)return;const own=epoch;working=true;try{const snap=await get();if(own!==epoch)return;const r=snap.exists()?snap.data().rev:0;
 if(manual){if(!snap.exists()){status('雲端沒有紀錄');return;}if(!confirm('以雲端紀錄取代本機？建議先備份本機。'))return;apply(snap.data().payload);rev=r;blocked=false;status('已讀取雲端');return;}
 if(blocked)return;if(r===rev)return;if(read()!==baseline){blocked=true;status('進度衝突，請選擇版本');$('cloudPanel').hidden=false;return;}if(snap.exists()){apply(snap.data().payload);rev=r;status('已同步');}
 }catch(e){status('無法讀取雲端，請檢查網路');}finally{working=false;}}
 $('cloudSignIn').onclick=async()=>{try{await authMod.signInWithEmailAndPassword(auth,$('cloudEmail').value.trim(),$('cloudPassword').value);$('cloudPassword').value='';}catch(e){status('登入失敗：'+e.code);}};
 $('cloudBackup').onclick=()=>window.studyData.backup();
 $('cloudPull').onclick=()=>pull(true);
 $('cloudPush').onclick=async()=>{if(!ref||working)return;if(!confirm('確定以本機紀錄更新雲端？其他裝置的舊紀錄可能被取代。'))return;try{const snap=await get();rev=snap.exists()?snap.data().rev:0;await push(true);}catch(e){status('上傳失敗，請檢查網路');}};
 $('cloudLogout').onclick=async()=>{if(working){status('同步中，請稍後再登出');return;}if(!blocked&&read()!==baseline)await sync();if(read()!==baseline&&!confirm('有尚未同步的本機進度，仍要登出？'))return;await authMod.signOut(auth);};
 authMod.onAuthStateChanged(auth,async user=>{const own=++epoch;clearTimeout(timer);ref=null;rev=null;baseline=null;blocked=true;$('cloudLogin').hidden=!!user;$('cloudActions').hidden=!user;if(!user){status('未登入');return;}$('cloudUser').textContent=user.email;ref=fs.doc(store,'users',user.uid,'study','progress');try{const snap=await get();if(own!==epoch)return;rev=snap.exists()?snap.data().rev:0;if(snap.exists()&&snap.data().payload===read()){baseline=read();blocked=false;status('已同步');}else{status(snap.exists()?'請選擇本機或雲端進度':'首次登入：請上傳本機');$('cloudPanel').hidden=false;}}catch(e){status('無法連線，請檢查規則及網路');}});
 window.addEventListener('focus',()=>pull());window.addEventListener('online',()=>{if(!blocked){sync();pull();}});setInterval(()=>{if(!document.hidden&&!blocked){if(read()!==baseline)sync();else pull();}},15000);
}
boot().catch(e=>{console.error(e);status('雲端初始化失敗');});
