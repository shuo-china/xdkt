/* Ghidra C pseudocode, not original C# source.
Assembly-CSharp.dll/PanelMain_Equipment_Equipment
Managed signature: Void OnShow()
Native signature: void PanelMain_Equipment_Equipment_OnShow(PanelMain_Equipment_Equipment * this, MethodInfo * method)
Address: 0x4027770
Pointer pointees are opaque; see C# declarations for field offsets.
*/

/* WARNING: Globals starting with '_' overlap smaller symbols at the same address */
/* Assembly-CSharp.dll/PanelMain_Equipment_Equipment
   void PanelMain_Equipment_Equipment_OnShow(PanelMain_Equipment_Equipment * this, MethodInfo *
   method)
   Recovered static metadata; pointer pointees are opaque. Unknown by-value types are not guessed.
    */

void PanelMain_Equipment_Equipment_OnShow_04027770
               (PanelMain_Equipment_Equipment *self,MethodInfo *method)

{
  undefined4 uVar1;
  bool bVar2;
  byte bVar3;
  int iVar4;
  ILFixDynamicMethodWrapper *self_00;
  MethodInfo *method_00;
  Object *pOVar5;
  PanelMain_Equipment_SetEffect *self_01;
  IGuideQuest *pIVar6;
  undefined8 *puVar7;
  MethodInfo *method_01;
  MethodInfo *method_02;
  MethodInfo *extraout_x1;
  MethodInfo *extraout_x1_00;
  MethodInfo *method_03;
  MethodInfo *method_04;
  MethodInfo *method_05;
  MethodInfo *method_06;
  MethodInfo *method_07;
  MethodInfo *method_08;
  long lVar8;
  ulong uVar9;
  int *piVar10;
  Component *component;
  
  if ((bRam00000000082dccc3 & 1) == 0) {
    func_0x0349e548(&DAT_07d5e2c8);
    func_0x0349e548(&DAT_07d60868);
    func_0x0349e548(&DAT_07db06c0);
    func_0x0349e548(&DAT_07d50b58);
    func_0x0349e548(&DAT_07dbd060);
    func_0x0349e548(&DAT_07d533f0);
    func_0x0349e548(&DAT_07dbd878);
    func_0x0349e548(&DAT_07dbdaa8);
    func_0x0349e548(&DAT_07dbd818);
    func_0x0349e548(&DAT_07d53820);
    func_0x0349e548(&DAT_07d53728);
    func_0x0349e548(&DAT_07d53700);
    bRam00000000082dccc3 = 1;
  }
  bVar3 = WrappersManagerImpl_IsPatched_03f53f70(0x4e43,(MethodInfo *)0x0);
  if ((bVar3 & 1) == 0) {
    if (*(PanelMain_Equipment_SetEffect **)(self + 0x118) != (PanelMain_Equipment_SetEffect *)0x0) {
      PanelMain_Equipment_SetEffect_OnceNotEffect_04027b14
                (*(PanelMain_Equipment_SetEffect **)(self + 0x118),method_01);
      PanelMain_Equipment_Equipment_UpdateInfo_04027b60(self,method_02);
      bVar3 = PanelMain_Equipment_Equipment_get_IsShowLevelUpAllButton_04026030(method_00);
      component = *(Component **)(self + 0xb0);
      if (*(int *)(_DAT_07d5e2c8 + 0xe4) == 0) {
        func_0x0349e6c8(_DAT_07d5e2c8);
      }
      GUtils_SetActive_2_036271f8(component,bVar3 & 1,(MethodInfo *)0x0);
      if (*(int *)(_DAT_07d533f0 + 0xe4) == 0) {
        func_0x0349e6c8();
      }
      pOVar5 = SingletonEnvAsset_1_System_Object__get_Instance_05473610(_DAT_07dbd060);
      if (pOVar5 != (Object *)0x0) {
        MainCamera_SetCameraY_047a3394((MainCamera *)pOVar5,-3.0,0.2,(MethodInfo *)0x0);
        if (*(int *)(_DAT_07d50b58 + 0xe4) == 0) {
          func_0x0349e6c8();
        }
        pOVar5 = PanelBase_1_System_Object__get_Instance_053c85d0(_DAT_07db06c0);
        if ((pOVar5 != (Object *)0x0) && (*(PartMenu **)(pOVar5 + 0xa8) != (PartMenu *)0x0)) {
          method_08 = (MethodInfo *)0x0;
          PartMenu_SetActiveUI_03b97330(*(PartMenu **)(pOVar5 + 0xa8),'\0',(MethodInfo *)0x0);
          if (*(int *)(_DAT_07d53700 + 0xe4) == 0) {
            func_0x0349e6c8();
          }
          pOVar5 = SingletonObj_1_System_Object__get_Instance_05474e84(_DAT_07dbd818);
          if (pOVar5 != (Object *)0x0) {
            uVar1 = *(undefined4 *)(pOVar5 + 0x88);
            method_03 = extraout_x1;
            if (cRam00000000082dcd5b == '\0') {
              func_0x0349e548(&DAT_07d59130);
              cRam00000000082dcd5b = '\x01';
              method_03 = extraout_x1_00;
            }
            self_01 = *(PanelMain_Equipment_SetEffect **)(self + 0x118);
            **(undefined4 **)(_DAT_07d59130 + 0xb8) = uVar1;
            if (self_01 != (PanelMain_Equipment_SetEffect *)0x0) {
              PanelMain_Equipment_SetEffect_UpdateInfo_04027bc0(self_01,method_03);
              PanelMain_Equipment_Equipment_RefreshEquipmentUpArrow_04026f1c(self,method_04);
              PanelMain_Equipment_Equipment_RefreshEquipTabAwakeningReddot_04027100(self,method_05);
              PanelMain_Equipment_Equipment_UpdateEquipmentTypeTabInfoLock_04027eac(self,method_06);
              PanelMain_Equipment_Equipment_UpdateEquippedCellLock_04027ff0(self,method_07);
              if (*(int *)(_DAT_07d53728 + 0xe4) == 0) {
                func_0x0349e6c8();
              }
              pOVar5 = SingletonObj_1_System_Object__get_Instance_05474e84(_DAT_07dbd878);
              if ((pOVar5 != (Object *)0x0) &&
                 (*(GuideQuest **)(pOVar5 + 0x30) != (GuideQuest *)0x0)) {
                pIVar6 = GuideQuest_get_CurrentGuideQuestData_04506068
                                   (*(GuideQuest **)(pOVar5 + 0x30),(MethodInfo *)0x0);
                if (pIVar6 == (IGuideQuest *)0x0) {
                  bVar2 = false;
                }
                else {
                  lVar8 = *(long *)pIVar6;
                  uVar9 = (ulong)*(ushort *)(lVar8 + 0x12e);
                  if (uVar9 != 0) {
                    piVar10 = (int *)(*(long *)(lVar8 + 0xb0) + 8);
                    do {
                      if (*(long *)(piVar10 + -2) == _DAT_07d60868) {
                        puVar7 = (undefined8 *)(lVar8 + (long)(*piVar10 + 10) * 0x10 + 0x138);
                        goto LAB_04027a5c;
                      }
                      uVar9 = uVar9 - 1;
                      piVar10 = piVar10 + 4;
                    } while (uVar9 != 0);
                  }
                  method_08 = (MethodInfo *)(Elf64_Ehdr_00000000.e_ident_pad + 1);
                  puVar7 = (undefined8 *)func_0x034d830c(pIVar6);
LAB_04027a5c:
                  iVar4 = (*(code *)*puVar7)(pIVar6,puVar7[1]);
                  bVar2 = iVar4 == 0x7d;
                }
                if (*(int *)(_DAT_07d53728 + 0xe4) == 0) {
                  func_0x0349e6c8();
                }
                pOVar5 = SingletonObj_1_System_Object__get_Instance_05474e84(_DAT_07dbd878);
                if ((pOVar5 != (Object *)0x0) &&
                   (*(GuideQuest **)(pOVar5 + 0x30) != (GuideQuest *)0x0)) {
                  bVar3 = GuideQuest_IsClearGuideQuest_04507ac8
                                    (*(GuideQuest **)(pOVar5 + 0x30),(MethodInfo *)0x0);
                  if (*(int *)(_DAT_07d53820 + 0xe4) == 0) {
                    func_0x0349e6c8(_DAT_07d53820);
                  }
                  pOVar5 = SingletonObj_1_System_Object__get_Instance_05474e84(_DAT_07dbdaa8);
                  if (pOVar5 != (Object *)0x0) {
                    if (((pOVar5[0x338] != (Object)0x0 | bVar2 ^ 0xffU | bVar3) & 1) == 0) {
                      PanelMain_Equipment_Equipment_ClickEquipmentTypeTabButton_0402694c
                                (self,0,method_08);
                      return;
                    }
                    return;
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  else {
    self_00 = WrappersManagerImpl_GetPatch_03f54024(0x4e43,(MethodInfo *)0x0);
    if (self_00 != (ILFixDynamicMethodWrapper *)0x0) {
      ILFixDynamicMethodWrapper___Gen_Wrap_0_03e05720(self_00,(Object *)self,(MethodInfo *)0x0);
      return;
    }
  }
  func_0x0349e7f4();
  return;
}

