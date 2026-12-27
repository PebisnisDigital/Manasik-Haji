import './contestPrivateAccess.css';
export function mountContestGroupAccess(root:HTMLElement){
 root.className='contestGroupPanel';root.replaceChildren();
 const group=document.createElement('a');group.className='contestGroupButton';group.textContent='Gabung Grup 50 Juta';
 group.href=new URL('/api/registration/contest-group-open',location.origin).href;group.target='_blank';group.rel='noopener noreferrer';
 root.append(group);
}
