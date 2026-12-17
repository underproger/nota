const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
module.exports=async(n)=>{try{
 const bar={x:0,y:852,width:1400,height:48};n.strip.api={bar:()=>bar,at:()=>({cls:'Shell_TrayWnd',rect:bar}),setting:(k,d)=>(k==='TaskbarDa'?0:d)};
 await wait(2500);await n.act('play',{watchEndpoint:{videoId:'vid00000002',playlistId:'x'}});await wait(2500);
 const m=async(label)=>{n.app.getAppMetrics();await wait(8000);const a=n.app.getAppMetrics();const cpu=a.reduce((s,p)=>s+p.cpu.percentCPUUsage,0),mem=a.reduce((s,p)=>s+p.memory.workingSetSize,0)/1024;const w=n.strip.win&&a.find(p=>p.pid===n.strip.win.webContents.getOSProcessId());console.log(label,'| процессор, % от всего компьютера:',cpu.toFixed(2),'| память всего, МБ:',mem.toFixed(0),'| процесс виджета, МБ:',w?(w.memory.workingSetSize/1024).toFixed(0):'-','| процессов',a.length)};
 await m('большое окно + виджет, музыка играет');
 n.main.hide();await wait(800);await m('только виджет, музыка играет');
 await n.act('set','strip',false);await wait(800);await m('без виджета, музыка играет');
 await n.act('set','strip',true);await wait(1500);await n.act('toggle');await wait(1500);await m('только виджет, пауза');
}catch(e){console.log(e)}finally{n.app.exit(0)}};
