import type {ReactNode} from 'react'
export type NavIcon='home'|'clipboard'|'school'|'user'|'login'|'info'|'download'|'calendar'
const paths:Record<NavIcon,ReactNode>={
 home:<><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></>,
 calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2"/></>,
 clipboard:<><rect x="5" y="4" width="14" height="17" rx="2"/><rect x="9" y="2" width="6" height="4" rx="1" fill="var(--nav-icon-bg,transparent)"/><path d="M9 11h6M9 15h6"/></>,
 school:<><path d="m3 10 9-7 9 7v11H3zM9 21v-6h6v6M7 12h2m6 0h2"/><path d="M12 6v3"/></>,
 user:<><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>,
 login:<><path d="M13 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6M3 12h12m-5-5 5 5-5 5"/></>,
 info:<><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></>,
 download:<><path d="M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></>
}
export function NavBar({items,active,onSelect,mobile,label}:{items:{id:string;label:string;icon:NavIcon}[];active:string;onSelect:(id:string)=>void;mobile:boolean;label:string}){
 return <nav aria-label={label} className={mobile?'bottom-nav':'side-nav'}>{items.map(t=><button type="button" key={t.id} className={active===t.id?'nav-item active':'nav-item'} aria-current={active===t.id?'page':undefined} onClick={()=>onSelect(t.id)}><span className="nav-icon-wrap"><svg className="nav-svg" data-icon={t.icon} aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[t.icon]}</svg></span><span className="nav-label">{t.label}</span></button>)}</nav>
}
