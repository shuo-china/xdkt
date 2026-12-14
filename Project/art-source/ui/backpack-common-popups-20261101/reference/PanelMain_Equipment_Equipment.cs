/*
 * Generated code file by Il2CppInspector - http://www.djkaty.com - https://github.com/djkaty
 */

using System;
using System.Diagnostics;
using System.Runtime.CompilerServices;
using Cysharp.Threading.Tasks;
using Cysharp.Threading.Tasks.CompilerServices;
using MonsterQuest;
using TMPro;
using UnityEngine;

// Image 0: Assembly-CSharp.dll - Assembly: Assembly-CSharp, Version=0.0.0.0, Culture=neutral, PublicKeyToken=null - Types 0-8708

public sealed class PanelMain_Equipment_Equipment : SubPanelBase<PanelMain_Equipment_Equipment> // TypeDefIndex: 827
{
	// Fields
	public CellEquipment[] cellsEquipped; // 0x80
	public RectTransform[] rtAccessoryLockArr; // 0x88
	public GScroll scrollEquipment; // 0x90
	public PartWorldPlayerImage partWorldPlayerImage; // 0x98
	public EquipmentTypeTabInfo[] equipmentTypeTabInfoArr; // 0xA0
	public GButton btnClose; // 0xA8
	public GButton btnAutoEquip; // 0xB0
	public GButton btnCostume; // 0xB8
	public GButton btnArmory; // 0xC0
	public GButton btnCollection; // 0xC8
	public GButton btnOrb; // 0xD0
	public GButton btnCraft; // 0xD8
	public GButton btnHide; // 0xE0
	public GButton btnFusion; // 0xE8
	public TextMeshProUGUI txtAtk; // 0xF0
	public TextMeshProUGUI txtHp; // 0xF8
	public RectTransform rtCharacter; // 0x100
	public GameObject goEmpty; // 0x108
	public Animator openAnimator; // 0x110
	public PanelMain_Equipment_SetEffect setEffect; // 0x118
	private float _originalCharacterPosY; // 0x120
	private int curEquipmentTypeTabIndex; // 0x124

	// Properties
	public static bool IsShowLevelUpAllButton { get; } // 0x04026030-0x040260AC 
	public bool HasCurEquipmentTabMoreEffectiveEquipment { get; } // 0x040260AC-0x04026124 

	// Nested types
	[Serializable]
	[CompilerGenerated]
	private sealed class __c // TypeDefIndex: 823
	{
		// Fields
		public static readonly __c __9; // 0x00
		public static System.Action __9__60_0; // 0x08

		// Constructors
		static __c(); // 0x0402A544-0x0402A5AC
		public __c(); // 0x0402A5AC-0x0402A5B4

		// Methods
		internal void _ShowMaxSlotAlarm_b__60_0(); // 0x0402A5B4-0x0402A644
	}

	[CompilerGenerated]
	private sealed class __c__DisplayClass26_0 // TypeDefIndex: 824
	{
		// Fields
		public int index; // 0x10
		public PanelMain_Equipment_Equipment __4__this; // 0x18

		// Constructors
		public __c__DisplayClass26_0(); // 0x04026944-0x0402694C

		// Methods
		internal void _OnInit_b__1(); // 0x0402A644-0x0402A660
	}

	[CompilerGenerated]
	private sealed class __c__DisplayClass42_0 // TypeDefIndex: 825
	{
		// Fields
		public UnityEngine.Transform tf; // 0x10

		// Constructors
		public __c__DisplayClass42_0(); // 0x04029030-0x04029038

		// Methods
		internal void _StartEquipAnimation_b__0(); // 0x0402A660-0x0402A6C0
	}

	[CompilerGenerated]
	private struct _OnHide_d__37 : IAsyncStateMachine // TypeDefIndex: 826
	{
		// Fields
		public int __1__state; // 0x00
		public AsyncUniTaskMethodBuilder __t__builder; // 0x08

		// Methods
		private void MoveNext(); // 0x0402A6C0-0x0402A914
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine); // 0x0402A914-0x0402A920
	}

	// Constructors
	public PanelMain_Equipment_Equipment(); // 0x0402A418-0x0402A460

	// Methods
	protected override void OnInit(); // 0x04026124-0x04026828
	public void ShowAnimationSkip(); // 0x04026B3C-0x04026C58
	private void ClickFusion(); // 0x04026C58-0x04026D30
	public UnityEngine.Transform GetHasMoreEffectiveEquipmentTabTransform(); // 0x04026E60-0x04026F1C
	public void RefreshEquipmentUpArrow(); // 0x04026F1C-0x04027100
	public void RefreshEquipTabAwakeningReddot(); // 0x04027100-0x04027278
	private void SetContentsDisplay(); // 0x04026828-0x04026944
	private void MountRemoveAction(int presetNumber); // 0x04027278-0x0402734C
	private void MountSetAction(int presetNumber, MonsterQuest.ItemType mount); // 0x040274A4-0x04027590
	public override void Show(); // 0x04027590-0x04027770
	protected override void OnShow(); // 0x04027770-0x04027B14
	protected override async UniTask OnHide(); // 0x0402815C-0x04028220
	private void ClickClose(); // 0x04028220-0x0402826C
	public void UpdateInfo(); // 0x04027B60-0x04027BC0
	private void UpdateEquippedCell(); // 0x0402826C-0x040284CC
	public void StartEquipmentAnimation(EquipmentType type); // 0x04028DAC-0x04028E34
	public static void StartEquipAnimation(UnityEngine.Transform tf); // 0x04028E34-0x04029030
	private void UpdateScrollData(); // 0x040284CC-0x04028910
	public int EquipmentSortGrade(EquipmentInfo a, EquipmentInfo b); // 0x04029038-0x04029388
	public void SetCharacterDisplay(); // 0x0402734C-0x040274A4
	private void UpdateCharacterDisplay(CostumeData costumeData); // 0x04029388-0x0402947C
	public void AutoEquip(EquipmentType equipmentType = EquipmentType.None /* Metadata: 0x01366307 */); // 0x0402947C-0x04029A54
	private void ClickAutoEquip(); // 0x04029A54-0x04029B34
	private void SetPowerTexts(); // 0x04028910-0x04028D14
	private void ClickEquipmentTypeTabButton(int index); // 0x0402694C-0x04026A94
	private void InitTabColor(); // 0x04026A94-0x04026B3C
	private void ClickCostume(); // 0x04029B34-0x04029BE4
	private void ClickCollection(); // 0x04029BE4-0x04029D3C
	private void ClickOrb(); // 0x04029D3C-0x04029FC4
	private void ClickCraft(); // 0x04029FC4-0x0402A1D4
	private void UpdateEquipmentTypeTabInfoLock(); // 0x04027EAC-0x04027FF0
	private void UpdateEquippedCellLock(); // 0x04027FF0-0x0402815C
	private void ClickArmory(); // 0x0402A1D4-0x0402A284
	public void UpdateEquippedCellArmoryLevel(); // 0x04028D14-0x04028DAC
	public static void ShowMaxSlotAlarm(); // 0x0402A284-0x0402A418
	[CompilerGenerated]
	private void _OnInit_b__26_0(bool block); // 0x0402A460-0x0402A524
	public void __iFixBaseProxy_OnInit(); // 0x0402A524-0x0402A52C
	public void __iFixBaseProxy_Show(); // 0x0402A52C-0x0402A534
	public void __iFixBaseProxy_OnShow(); // 0x0402A534-0x0402A53C
	public UniTask __iFixBaseProxy_OnHide(); // 0x0402A53C-0x0402A544
}

