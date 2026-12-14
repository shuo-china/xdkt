/* Ghidra C pseudocode, not original C# source.
Assembly-CSharp.dll/PanelMain_Equipment_Equipment
Managed signature: Void ClickClose()
Native signature: void PanelMain_Equipment_Equipment_ClickClose(PanelMain_Equipment_Equipment * this, MethodInfo * method)
Address: 0x4028220
Pointer pointees are opaque; see C# declarations for field offsets.
*/

/* Assembly-CSharp.dll/PanelMain_Equipment_Equipment
   void PanelMain_Equipment_Equipment_ClickClose(PanelMain_Equipment_Equipment * this, MethodInfo *
   method)
   Recovered static metadata; pointer pointees are opaque. Unknown by-value types are not guessed.
    */

void PanelMain_Equipment_Equipment_ClickClose_04028220
               (PanelMain_Equipment_Equipment *self,MethodInfo *method)

{
  byte bVar1;
  ILFixDynamicMethodWrapper *self_00;
  
  bVar1 = WrappersManagerImpl_IsPatched_03f53f70(0x4e0f,(MethodInfo *)0x0);
  if ((bVar1 & 1) == 0) {
    SubPanelBase_Hide_03aba3b8(self,0);
    return;
  }
  self_00 = WrappersManagerImpl_GetPatch_03f54024(0x4e0f,(MethodInfo *)0x0);
  if (self_00 == (ILFixDynamicMethodWrapper *)0x0) {
    func_0x0349e7f4();
    return;
  }
  ILFixDynamicMethodWrapper___Gen_Wrap_0_03e05720(self_00,(Object *)self,(MethodInfo *)0x0);
  return;
}

