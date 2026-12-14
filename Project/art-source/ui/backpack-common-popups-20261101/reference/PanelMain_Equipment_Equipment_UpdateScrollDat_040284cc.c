/* Ghidra C pseudocode, not original C# source.
Assembly-CSharp.dll/PanelMain_Equipment_Equipment
Managed signature: Void UpdateScrollData()
Native signature: void PanelMain_Equipment_Equipment_UpdateScrollData(PanelMain_Equipment_Equipment * this, MethodInfo * method)
Address: 0x40284cc
Pointer pointees are opaque; see C# declarations for field offsets.
*/

/* WARNING: Globals starting with '_' overlap smaller symbols at the same address */
/* Assembly-CSharp.dll/PanelMain_Equipment_Equipment
   void PanelMain_Equipment_Equipment_UpdateScrollData(PanelMain_Equipment_Equipment * this,
   MethodInfo * method)
   Recovered static metadata; pointer pointees are opaque. Unknown by-value types are not guessed.
    */

void PanelMain_Equipment_Equipment_UpdateScrollData_040284cc
               (PanelMain_Equipment_Equipment *self,MethodInfo *method)

{
  undefined4 uVar1;
  ushort uVar2;
  byte bVar3;
  ILFixDynamicMethodWrapper *self_00;
  long lVar4;
  long lVar5;
  EquipmentManager *pEVar6;
  ulong uVar7;
  long *plVar8;
  undefined8 uVar9;
  Object *list;
  IList_1_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ *pIVar10;
  long lVar11;
  long *unaff_x22;
  undefined1 auVar12 [16];
  undefined1 auVar13 [12];
  long lStack_88;
  List_1_T_Enumerator_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ *pLStack_80;
  undefined8 uStack_78;
  long lStack_70;
  List_1_T_Enumerator_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ *pLStack_68;
  undefined8 uStack_60;
  undefined4 uStack_44;
  
  list = (Object *)0x82dc000;
  if ((bRam00000000082dccc7 & 1) == 0) {
    func_0x0349e548(&DAT_07d86448);
    func_0x0349e548(&DAT_07d86450);
    func_0x0349e548(&DAT_07d3aad0);
    func_0x0349e548(&DAT_07d91498);
    func_0x0349e548(&DAT_07d914a0);
    func_0x0349e548(&DAT_07d914a8);
    func_0x0349e548(&DAT_07d5d170);
    func_0x0349e548(&DAT_07d5d1d0);
    func_0x0349e548(&DAT_07de3438);
    func_0x0349e548(&DAT_07da01c0);
    func_0x0349e548(&DAT_07da1d60);
    func_0x0349e548(&DAT_07da01e8);
    bRam00000000082dccc7 = 1;
  }
  lStack_70 = 0;
  pLStack_68 = (List_1_T_Enumerator_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ *)0x0;
  uStack_60 = 0;
  bVar3 = WrappersManagerImpl_IsPatched_03f53f70(0x4e22,(MethodInfo *)0x0);
  pIVar10 = (IList_1_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ *)list;
  if ((bVar3 & 1) == 0) {
    lVar11 = *(long *)(self + 0xa0);
    if (lVar11 != 0) {
      if (*(uint *)(lVar11 + 0x18) <= *(uint *)(self + 0x124)) goto LAB_04028894;
      lVar11 = *(long *)(lVar11 + (long)(int)*(uint *)(self + 0x124) * 8 + 0x20);
      if (lVar11 != 0) {
        pIVar10 = (IList_1_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ *)
                  (ulong)*(uint *)(lVar11 + 0x18);
        if (*(int *)(_DAT_07d5d1d0 + 0xe4) == 0) {
          func_0x0349e6c8();
        }
        unaff_x22 = (long *)0x82dc000;
        if (cRam00000000082dcd5c == '\0') {
          func_0x0349e548(&DAT_07d5d1d0);
          cRam00000000082dcd5c = '\x01';
        }
        if (*(int *)(_DAT_07d5d1d0 + 0xe4) == 0) {
          func_0x0349e6c8();
        }
        if (**(long **)(_DAT_07d5d1d0 + 0xb8) != 0) {
          lVar11 = EquipmentTypeItemTypeCache_GetItemTypes_03f8ab68
                             (**(long **)(_DAT_07d5d1d0 + 0xb8),pIVar10,1,0);
          unaff_x22 = (long *)&DAT_07d3aad0;
          if (*(int *)(_DAT_07d3aad0 + 0xe4) == 0) {
            func_0x0349e6c8(_DAT_07d3aad0);
          }
          list = CollectionPool_2_System_Object_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType__Get_0579d544
                           (_DAT_07d86448);
          if (lVar11 != 0) {
            List_1_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType__GetEnumerator_05369ba8
                      (lVar11,&lStack_88,_DAT_07da1d60);
            pLStack_68 = pLStack_80;
            lStack_70 = lStack_88;
            uStack_60 = uStack_78;
            pLStack_80 = (List_1_T_Enumerator_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ *)
                         &lStack_70;
            lStack_88 = 0;
LAB_040286f0:
            bVar3 = List_1_T_Enumerator_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType__MoveNext_0527a4a8
                              ((List_1_T_Enumerator_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_
                                *)&lStack_70,_DAT_07d914a0);
            lVar11 = _DAT_07d914a8;
            if ((bVar3 & 1) == 0) {
              List_1_T_Enumerator_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType__Dispose_0527a4a4
                        ((List_1_T_Enumerator_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ *)
                         &lStack_70,_DAT_07d91498);
              goto LAB_040287f0;
            }
            lVar4 = *(long *)(_DAT_07d914a8 + 0x20);
            uVar2 = *(ushort *)(lVar4 + 0x135);
            if ((uVar2 & 1) == 0) {
              lVar5 = func_0x034d7fd0();
              lVar4 = *(long *)(lVar11 + 0x20);
              uVar2 = *(ushort *)(lVar4 + 0x135);
            }
            else {
              lVar5 = lVar4;
            }
            uVar1 = *(undefined4 *)(*(long *)(*(long *)(lVar5 + 0xc0) + 0x10) + 0xfc);
            if ((uVar2 & 1) == 0) {
              lVar4 = func_0x034d7fd0();
            }
            uVar9 = func_0x0349e570(&lStack_70,
                                    *(long *)(*(long *)(*(long *)(lVar4 + 0xc0) + 8) + 0x80) + 0x60)
            ;
            func_0x07489410(&uStack_44,uVar9,uVar1);
            uVar1 = uStack_44;
            if (*(int *)(_DAT_07d5d170 + 0xe4) == 0) {
              func_0x0349e6c8();
            }
            pEVar6 = EquipmentManager_get_Instance_03f77394((MethodInfo *)0x0);
            if (pEVar6 != (EquipmentManager *)0x0) goto code_r0x0402878c;
            func_0x0349e7f4();
            goto LAB_04028888;
          }
        }
      }
    }
  }
  else {
    self_00 = WrappersManagerImpl_GetPatch_03f54024(0x4e22,(MethodInfo *)0x0);
    if (self_00 != (ILFixDynamicMethodWrapper *)0x0) {
      ILFixDynamicMethodWrapper___Gen_Wrap_0_03e05720(self_00,(Object *)self,(MethodInfo *)0x0);
      return;
    }
  }
LAB_04028890:
  do {
    func_0x0349e7f4();
    list = (Object *)pIVar10;
LAB_04028894:
    auVar13 = func_0x0349e7fc();
    uVar9 = auVar13._0_8_;
    if (auVar13._8_4_ != 1) {
LAB_040288f8:
      func_0x0322e334(&lStack_88);
      func_0x035c115c(uVar9);
      func_0x03226360();
      return;
    }
    plVar8 = (long *)func_0x074893c0();
    lVar11 = *plVar8;
    lStack_88 = lVar11;
    func_0x074893d0();
    List_1_T_Enumerator_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType__Dispose_0527a4a4
              (pLStack_80,_DAT_07d91498);
    if (lVar11 != 0) {
      uVar9 = func_0x0349e7ec(lVar11);
      goto LAB_040288f8;
    }
LAB_040287f0:
    pIVar10 = (IList_1_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ *)list;
    if (*(GScroll **)(self + 0x90) != (GScroll *)0x0) {
      GScroll_SetData_2_050f8720
                (*(GScroll **)(self + 0x90),
                 (IList_1_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ *)list,
                 (Action_2_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_Object_ *)0x0,0,
                 _DAT_07de3438);
      if (((*(GScroll **)(self + 0x90) != (GScroll *)0x0) &&
          (GScroll_UpdateAll_03ab05c4(*(GScroll **)(self + 0x90),(MethodInfo *)0x0),
          list != (Object *)0x0)) && (*(GameObject **)(self + 0x108) != (GameObject *)0x0)) {
        GameObject_SetActive_07068924
                  (*(GameObject **)(self + 0x108),*(int *)(list + 0x18) < 1,(MethodInfo *)0x0);
        if (*(int *)(*unaff_x22 + 0xe4) == 0) {
          func_0x0349e6c8();
        }
        CollectionPool_2_System_Object_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType__Release_0579d6ac
                  (list,_DAT_07d86450);
        return;
      }
    }
  } while( true );
code_r0x0402878c:
  uVar7 = EquipmentManager_IsHiddenByHigherGrade_1_03f82348(pEVar6,uVar1,0);
  if ((uVar7 & 1) == 0) {
    if (*(int *)(_DAT_07d5d170 + 0xe4) == 0) {
      func_0x0349e6c8();
    }
    pEVar6 = EquipmentManager_get_Instance_03f77394((MethodInfo *)0x0);
    if (pEVar6 == (EquipmentManager *)0x0) {
LAB_04028888:
      auVar12 = func_0x0349e7f4();
    }
    else {
      uVar9 = EquipmentManager_Get_03f78344(pEVar6,uVar1,0);
      auVar12._8_8_ = uVar9;
      auVar12._0_8_ = uVar9;
      if (list != (Object *)0x0) {
        func_0x035d04f0(list,uVar9,_DAT_07da01c0);
        goto LAB_040286f0;
      }
    }
    func_0x0349e7f4(auVar12._0_8_,auVar12._8_8_);
    pIVar10 = (IList_1_Unity_IL2CPP_Metadata_Il2CppFullySharedGenericType_ *)list;
    goto LAB_04028890;
  }
  goto LAB_040286f0;
}

