/** Use the same visible two-button controls as a player; never force-click hidden UI. */
export async function pressAction(page,name,touch=false){
 const press=l=>touch?l.tap():l.click();
 if(!await page.locator('#simplePlay').count())return press(page.getByRole('button',{name,exact:true}));
 const choice=page.locator('.simpleWorldChoices').getByRole('button',{name,exact:true});
 const single=page.locator('#simpleAction');
 await page.waitForFunction(name=>{const single=document.querySelector('#simpleAction');const choices=Array.from(document.querySelectorAll('.simpleWorldChoices button'));return choices.some(b=>b.textContent===name&&b.getClientRects().length>0)||!!single&&!single.hidden&&!single.disabled&&single.getClientRects().length>0&&single.textContent?.trim().toLocaleUpperCase('id-ID')===name.trim().toLocaleUpperCase('id-ID');},name,{timeout:150000});
 if(await choice.isVisible())await press(choice);else await press(single);
}
export async function fieldAction(page,name,touch=false){
 await page.waitForFunction(name=>Array.from(document.querySelectorAll('#actions button')).some(b=>!b.disabled&&(b.textContent===name||b.textContent==='Jalan ke lokasi'||b.textContent?.startsWith('Dekati '))),name,{timeout:150000});
 const approach=await page.locator('#actions button').evaluateAll(bs=>bs.find(b=>!b.disabled&&(b.textContent==='Jalan ke lokasi'||b.textContent?.startsWith('Dekati ')))?.textContent);
 if(approach)await pressAction(page,approach,touch);
 try{await page.waitForFunction(name=>Array.from(document.querySelectorAll('#actions button')).some(b=>!b.disabled&&b.textContent===name),name,{timeout:150000});}catch(error){console.error('Field approach diagnostics',name,await page.locator('#coreScene').getAttribute('data-qa-walk'));throw error;}
 await pressAction(page,name,touch);
}
export async function miqatArrive(page){
 if(await page.locator('#miqatInteract').isDisabled())await page.locator('#simpleAction').click();
 try{await page.waitForFunction(()=>!document.querySelector('#miqatInteract').disabled,null,{timeout:150000});}catch(error){console.error('Arrival approach diagnostics',await page.locator('.miqatRoom').evaluate(e=>({...e.dataset})),await page.locator('[data-qa-walk]').first().getAttribute('data-qa-walk',{timeout:3000}).catch(()=>null));throw error;}
 const phase=await page.locator('.miqatRoom').getAttribute('data-phase'),step=await page.locator('.miqatRoom').getAttribute('data-transfer-step');
 await page.locator('#simpleAction').click();
 if(phase==='sai-transfer'&&Number(step)<3)return;
 if(phase==='arrival'&&await page.locator('.miqatRoom').getAttribute('data-arrival-stage')==='3'&&!await page.locator('.miqatDialog[open]').count()){await page.waitForFunction(()=>document.querySelector('.miqatRoom')?.dataset.kaabaVisible==='true');await page.locator('#simpleAction').click();}
 await page.locator('.miqatDialog[open]').waitFor();
}
