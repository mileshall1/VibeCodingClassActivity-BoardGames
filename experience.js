const soundToggle=document.querySelector('#mute-sound');
soundToggle.setAttribute('data-sound-toggle','');
const speedSelect=document.querySelector('#animation-speed');
function preference(key,value){
  try{
    if(value!==undefined)localStorage.setItem(key,value);
    else return localStorage.getItem(key);
  }catch{return null;}
}
let soundMuted=preference('battleship-muted')==='true';
speedSelect.value=['normal','fast','skip'].includes(preference('battleship-speed'))?preference('battleship-speed'):'normal';
let battleAudio=null;
let masterVolume=null;
function updateSoundButton(){
  for(const button of document.querySelectorAll('[data-sound-toggle]')){
    button.textContent=soundMuted?'Enable sound':'Mute sound';
    button.setAttribute('aria-pressed',String(soundMuted));
  }
  if(masterVolume)masterVolume.gain.value=soundMuted?0:.16;
}
function unlockAudio(){
  if(soundMuted)return;
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    if(!battleAudio){
      battleAudio=new Audio();
      masterVolume=battleAudio.createGain();
      masterVolume.gain.value=.16;masterVolume.connect(battleAudio.destination);
    }
    if(battleAudio.state==='suspended')battleAudio.resume().catch(()=>{});
  }catch{/* Audio support is optional; gameplay stays available. */}
}
soundToggle.onclick=()=>{
  soundMuted=!soundMuted;preference('battleship-muted',String(soundMuted));
  unlockAudio();updateSoundButton();
};
speedSelect.onchange=()=>preference('battleship-speed',speedSelect.value);
document.addEventListener('pointerdown',unlockAudio);
document.addEventListener('keydown',unlockAudio);
updateSoundButton();
function playBattleSound(kind){
  if(soundMuted)return;
  unlockAudio();
  if(!battleAudio||!masterVolume)return;
  const duration=kind==='sunk'?.9:kind==='launch'?.45:.35;
  const start=battleAudio.currentTime;
  const envelope=battleAudio.createGain();
  envelope.gain.setValueAtTime(.001,start);
  envelope.gain.exponentialRampToValueAtTime(.8,start+.025);
  envelope.gain.exponentialRampToValueAtTime(.001,start+duration);
  envelope.connect(masterVolume);
  const noise=battleAudio.createBuffer(1,Math.ceil(battleAudio.sampleRate*duration),battleAudio.sampleRate);
  const samples=noise.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  const source=battleAudio.createBufferSource();source.buffer=noise;
  const filter=battleAudio.createBiquadFilter();
  filter.type=kind==='miss'?'highpass':'lowpass';
  filter.frequency.setValueAtTime(kind==='launch'?2400:kind==='miss'?800:kind==='sunk'?700:1500,start);
  source.connect(filter);filter.connect(envelope);
  const tone=battleAudio.createOscillator();tone.type='triangle';
  tone.frequency.setValueAtTime(kind==='launch'?200:kind==='miss'?500:90,start);
  tone.frequency.exponentialRampToValueAtTime(35,start+duration);
  tone.connect(envelope);
  source.onended=()=>{source.disconnect();filter.disconnect();tone.disconnect();envelope.disconnect();};
  source.start(start);tone.start(start);source.stop(start+duration);tone.stop(start+duration);
}
function currentAnimationSpeed(){
  return speedSelect.value==='skip'?0:speedSelect.value==='fast'?2.5:1;
}
