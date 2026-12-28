import {describe,expect,it,vi} from "vitest";
import {keepDialogFocus} from "@/lib/aurora/dialog-focus";

type ControlOptions={tabIndex?:number;disabled?:boolean;hidden?:boolean;inert?:boolean;visibility?:string};
function fixture(options:ControlOptions[]=[{},{},{}]){
 const doc={activeElement:null as unknown,defaultView:{getComputedStyle:(element:{visibility:string})=>({visibility:element.visibility})}};
 const controls=options.map(option=>{
  const control={tabIndex:option.tabIndex??0,disabled:!!option.disabled,hidden:!!option.hidden,inert:!!option.inert,visibility:option.visibility||"visible",
   matches:()=>control.disabled,closest:()=>control.inert?{}:null,getClientRects:()=>control.hidden?[]:[{}],focus:vi.fn(()=>{doc.activeElement=control;})};
  return control;
 });
 const dialog={open:true,ownerDocument:doc,querySelectorAll:()=>controls,focus:vi.fn(()=>{doc.activeElement=dialog;})};
 const key=(overrides:Partial<KeyboardEvent>={})=>({key:"Tab",shiftKey:false,altKey:false,ctrlKey:false,metaKey:false,defaultPrevented:false,preventDefault:vi.fn(),...overrides});
 const press=(event=key())=>{keepDialogFocus(event,dialog as unknown as HTMLDialogElement);return event;};
 return {doc,controls,dialog,key,press};
}

describe("Aurora modal keyboard boundaries",()=>{
 it("wraps forward from the last control and backward from the first",()=>{
  const f=fixture();f.doc.activeElement=f.controls[2];expect(f.press().preventDefault).toHaveBeenCalledOnce();expect(f.doc.activeElement).toBe(f.controls[0]);
  expect(f.press(f.key({shiftKey:true})).preventDefault).toHaveBeenCalledOnce();expect(f.doc.activeElement).toBe(f.controls[2]);
 });
 it.each([false,true])("preserves native movement between controls (reverse=%s)",shiftKey=>{
  const f=fixture();f.doc.activeElement=f.controls[1];expect(f.press(f.key({shiftKey})).preventDefault).not.toHaveBeenCalled();expect(f.doc.activeElement).toBe(f.controls[1]);
 });
 it("ignores unavailable controls and recomputes after a form changes",()=>{
  const f=fixture([{disabled:true},{hidden:true},{inert:true},{visibility:"hidden"},{tabIndex:-1},{},{}]);
  f.doc.activeElement=f.controls[6];f.press();expect(f.doc.activeElement).toBe(f.controls[5]);
  f.controls[6].disabled=true;f.press();expect(f.doc.activeElement).toBe(f.controls[5]);
  f.controls[0].disabled=false;f.press();expect(f.doc.activeElement).toBe(f.controls[0]);
 });
 it("respects positive tab indexes before natural document order",()=>{
  const f=fixture([{},{tabIndex:2},{tabIndex:1}]);f.doc.activeElement=f.controls[0];f.press();expect(f.doc.activeElement).toBe(f.controls[2]);
  f.press(f.key({shiftKey:true}));expect(f.doc.activeElement).toBe(f.controls[0]);
 });
 it("recovers from a non-tabbable active element in either direction",()=>{
  const f=fixture();f.doc.activeElement={};f.press();expect(f.doc.activeElement).toBe(f.controls[0]);
  f.doc.activeElement=f.dialog;f.press(f.key({shiftKey:true}));expect(f.doc.activeElement).toBe(f.controls[2]);
 });
 it("keeps focus on the dialog when every control is temporarily disabled",()=>{
  const f=fixture([{disabled:true}]);expect(f.press().preventDefault).toHaveBeenCalledOnce();expect(f.doc.activeElement).toBe(f.dialog);
 });
 it("does not replace Escape, browser shortcuts, or a child's handled key",()=>{
  const f=fixture();f.doc.activeElement=f.controls[2];
  for(const args of [{key:"Escape"},{ctrlKey:true},{altKey:true},{metaKey:true},{defaultPrevented:true}])expect(f.press(f.key(args)).preventDefault).not.toHaveBeenCalled();
  f.dialog.open=false;expect(f.press().preventDefault).not.toHaveBeenCalled();expect(f.doc.activeElement).toBe(f.controls[2]);
 });
});
