import {useState} from "react";
import {Gifts} from "./Gifts";
import type {PageProps} from "../ui";
import "../redemption.css";
export function Redemption(props:PageProps){
 const [tab,setTab]=useState<"cdk"|"phrase">("cdk");
 return <section className="page-stack redemption-page">
  <header className="redemption-heading"><div><h2>激活码与口令</h2><p>管理激活码与口令码</p></div></header>
  <div className="redemption-tabs-shell"><div className="redemption-tabs" role="tablist" aria-label="激活码分类">{([["cdk","激活码"],["phrase","口令码"]] as const).map(([id,label])=><button role="tab" aria-selected={tab===id} className={tab===id?"active":""} key={id} onClick={()=>setTab(id)}>{label}</button>)}</div></div>
  <Gifts key={tab} {...props} mode={tab}/>
 </section>
}
