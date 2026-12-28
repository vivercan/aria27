type TabEvent=Pick<KeyboardEvent,"key"|"shiftKey"|"altKey"|"ctrlKey"|"metaKey"|"defaultPrevented"|"preventDefault">;

/** Native modal inertness is retained; Tab must not cycle into browser chrome. */
export function keepDialogFocus(event:TabEvent,dialog:HTMLDialogElement){
 if(event.key!=="Tab"||event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||!dialog.open)return;
 const doc=dialog.ownerDocument;
 // Recompute on each key: forms can disable controls or reveal fields while open.
 const controls=[...dialog.querySelectorAll<HTMLElement>('a[href],button,input,select,textarea,summary,[tabindex],[contenteditable="true"]')]
  .filter(element=>element.tabIndex>=0&&!element.matches(":disabled")&&!element.closest("[hidden],[inert]")&&element.getClientRects().length>0&&!["hidden","collapse"].includes(doc.defaultView!.getComputedStyle(element).visibility))
  .sort((a,b)=>(a.tabIndex||Number.MAX_SAFE_INTEGER)-(b.tabIndex||Number.MAX_SAFE_INTEGER));
 const first=controls[0],last=controls.at(-1),active=doc.activeElement;
 const outsideOrder=!controls.some(element=>element===active);
 const target=!first?dialog:event.shiftKey?(active===first||outsideOrder?last:null):(active===last||outsideOrder?first:null);
 if(target){event.preventDefault();target.focus();}
}
