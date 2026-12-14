/* Ghidra C pseudocode, not original C# source.
Assembly-CSharp.dll/PanelManager
Managed signature: Void BackPressForce()
Native signature: void PanelManager_BackPressForce(PanelManager * this, MethodInfo * method)
Address: 0x3b384f4
Pointer pointees are opaque; see C# declarations for field offsets.
*/

/* WARNING: Globals starting with '_' overlap smaller symbols at the same address */
/* Assembly-CSharp.dll/PanelManager
   void PanelManager_BackPressForce(PanelManager * this, MethodInfo * method)
   Recovered static metadata; pointer pointees are opaque. Unknown by-value types are not guessed.
    */

void PanelManager_BackPressForce_03b384f4(PanelManager *self,MethodInfo *method)

{
  byte bVar1;
  ILFixDynamicMethodWrapper *self_00;
  List_1_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ *self_01;
  Object *pOVar2;
  long *plStack_18;
  
  if ((bRam00000000082d8f3c & 1) == 0) {
    func_0x0349e548(&DAT_07da2d08);
    func_0x0349e548(&DAT_07da2d10);
    func_0x0349e548(&DAT_07db04c8);
    func_0x0349e548(&DAT_07d50ab8);
    bRam00000000082d8f3c = 1;
  }
  bVar1 = WrappersManagerImpl_IsPatched_03f53f70(0xc285,(MethodInfo *)0x0);
  if ((bVar1 & 1) == 0) {
    self_01 = *(List_1_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ **)(self + 0x48);
    if (self_01 != (List_1_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ *)0x0) {
      if (*(int *)(self_01 + 0x18) < 1) {
        if (*(int *)(_DAT_07d50ab8 + 0xe4) == 0) {
          func_0x0349e6c8();
        }
        pOVar2 = PanelBase_1_System_Object__get_Instance_053c85d0(_DAT_07db04c8);
        if (pOVar2 != (Object *)0x0) {
                    /* WARNING: Could not recover jumptable at 0x03b38608. Too many branches */
                    /* WARNING: Treating indirect jump as call */
          (**(code **)(*(long *)pOVar2 + 0x238))(pOVar2,*(undefined8 *)(*(long *)pOVar2 + 0x240));
          return;
        }
      }
      else {
        List_1_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType__get_Item_05367e20
                  (self_01,*(int *)(self_01 + 0x18) + -1,(MethodInfo *)&plStack_18);
        if (plStack_18 != (long *)0x0) {
          (**(code **)(*plStack_18 + 0x238))(plStack_18,*(undefined8 *)(*plStack_18 + 0x240));
          return;
        }
      }
    }
  }
  else {
    self_00 = WrappersManagerImpl_GetPatch_03f54024(0xc285,(MethodInfo *)0x0);
    if (self_00 != (ILFixDynamicMethodWrapper *)0x0) {
      ILFixDynamicMethodWrapper___Gen_Wrap_0_03e05720(self_00,(Object *)self,(MethodInfo *)0x0);
      return;
    }
  }
  func_0x0349e7f4();
  return;
}

