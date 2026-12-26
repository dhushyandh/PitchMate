export type InboxState<T>={items:T[];pending:string[]};
export function createInbox<T extends {id:string;read:boolean}>(io:{
  read:()=>Promise<InboxState<T>|null>;
  save:(state:InboxState<T>)=>Promise<void>;
  fetchRows:()=>Promise<T[]>;
  acknowledge:(ids:string[])=>Promise<void>;
}){
  // Serialize local writes only. A slow network must never block offline reads.
  let tail=Promise.resolve();
  function local(change?:(state:InboxState<T>)=>InboxState<T>){
    const op=tail.then(async()=>{
      const current=await io.read()??{items:[],pending:[]};
      if(!change)return current;
      const next=change(current);
      await io.save(next);
      return next;
    });
    tail=op.then(()=>{},()=>{});
    return op;
  }
  return {
    cached:()=>local().then(x=>x.items),
    mark:(id?:string)=>local(({items,pending})=>{
      const ids=new Set(pending);
      for(const row of items)if(!row.read&&(!id||row.id===id))ids.add(row.id);
      return {items:items.map(row=>ids.has(row.id)?{...row,read:true}:row),pending:[...ids]};
    }).then(x=>x.items),
    async sync(){
      const {pending}=await local();
      for(let i=0;i<pending.length;i+=50)await io.acknowledge(pending.slice(i,i+50));
      const rows=await io.fetchRows();
      const saved=await local(state=>{
        const read=new Set([...state.pending,...state.items.filter(x=>x.read).map(x=>x.id)]);
        return {items:rows.map(r=>read.has(r.id)?{...r,read:true}:r),
          pending:state.pending.filter(id=>!pending.includes(id))};
      });
      return saved.items;
    }
  };
}
