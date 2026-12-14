/*
 * Generated code file by Il2CppInspector - http://www.djkaty.com - https://github.com/djkaty
 */

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.CompilerServices;
using Cysharp.Threading.Tasks;
using IFix.Core;
using MEC;
using MonsterQuest;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

// Image 0: Assembly-CSharp.dll - Assembly: Assembly-CSharp, Version=0.0.0.0, Culture=neutral, PublicKeyToken=null - Types 0-8708

public sealed class PopupEquipmentInfo : PanelCommon<PopupEquipmentInfo> // TypeDefIndex: 863
{
	// Fields
	public StateGroupModule breakThroughBtnStateGroup; // 0xA0
	public RectTransform rtBox; // 0xA8
	public RectTransform rtActiveSkillBox; // 0xB0
	public RectTransform rtAtk; // 0xB8
	public RectTransform rtAtkSpd; // 0xC0
	public RectTransform rtHp; // 0xC8
	public RectTransform rtMp; // 0xD0
	public GButton[] btnClose; // 0xD8
	public GButton btnEquip; // 0xE0
	public GButton btnUnEquip; // 0xE8
	public GButton btnBack; // 0xF0
	public GButton btnFusion; // 0xF8
	public GButton btnAwakening; // 0x100
	public GButton btnAwakenRing; // 0x108
	public GButton btnBreakThrough; // 0x110
	public TextMeshProUGUI txtName; // 0x118
	public TextMeshProUGUI txtGrade; // 0x120
	public TextMeshProUGUI txtAtk; // 0x128
	public TextMeshProUGUI txtAtkTitle; // 0x130
	public TextMeshProUGUI txtHp; // 0x138
	public TextMeshProUGUI txtHpTitle; // 0x140
	public TextMeshProUGUI txtMp; // 0x148
	public TextMeshProUGUI txtMpTitle; // 0x150
	public TextMeshProUGUI txtAtkSpd; // 0x158
	public TextMeshProUGUI txtSkillName; // 0x160
	public TextMeshProUGUI txtSkillAbility; // 0x168
	public TextMeshProUGUI txtSetTitle; // 0x170
	public EquipmentDisplay equipmentDisplay; // 0x178
	public CellItemIcon cellSkillIcon; // 0x180
	public ScrollRect skillScroll; // 0x188
	public Image imgAttributeType; // 0x190
	public Image imgGradeBG; // 0x198
	public Image imgCurrentATKIcon; // 0x1A0
	public Image imgCurrentHPIcon; // 0x1A8
	public Animator boxAnimator; // 0x1B0
	private EquipmentInfo _equipmentInfo; // 0x1B8
	private CoroutineHandle _gradeUpAnimationCoroutine; // 0x1C0
	private List<Data_Equipment_SetAbility> _skillList; // 0x1C8
	private Data_Equipment_SetUniqueSkill _activeSkill; // 0x1D0
	public List<CellEquipmentSkill> cellSkillList; // 0x1D8
	public EquipmentInfo firstOpenInfo; // 0x1E0
	public bool? firstIsOtherInfo; // 0x1E8
	public GameObject goAwakeningReddot; // 0x1F0
	public GameObject goBreakThroughReddot; // 0x1F8
	public static CellEquipmentSetList lastClickedCell; // 0x00
	private int _presetNumber; // 0x200
	private bool _isOtherInfo; // 0x204
	private bool _isOnlyInfo; // 0x205
	private BuffType[] _descBuffTypeArr; // 0x208
	public GButton btnSkillDesc; // 0x210
	public RectTransform rtSkillDescBox; // 0x218
	public TextMeshProUGUI txtSkillDesc; // 0x220
	public List<EquipmentType> equippedTypeList; // 0x228
	private bool isShowSetAnimation; // 0x230
	public HorizontalLayoutGroup setListLayoutGroup; // 0x238
	public RectTransform rtSetList; // 0x240
	private List<CellEquipmentSetList> _cellSetList; // 0x248

	// Properties
	private TeamType DataTeamType { get; } // 0x0403C9D8-0x0403CA88 
	private bool CanEquip { get; } // 0x0403CA88-0x0403CBA8 

	// Nested types
	private enum EquipmentStatKind // TypeDefIndex: 859
	{
		WeaponAttack = 0,
		RingAttackPer = 1,
		ArmorHp = 2,
		PendantHpPer = 3,
		WeaponAttackSpeed = 4,
		MpAdd = 5,
		MpChargeAdd = 6
	}

	[Serializable]
	[CompilerGenerated]
	private sealed class __c // TypeDefIndex: 860
	{
		// Fields
		public static readonly __c __9; // 0x00
		public static Comparison<Data_Equipment_SetAbility> __9__96_2; // 0x08

		// Constructors
		static __c(); // 0x04043D74-0x04043DDC
		public __c(); // 0x04043DDC-0x04043DE4

		// Methods
		internal int _SetSkillList_b__96_2(Data_Equipment_SetAbility a, Data_Equipment_SetAbility b); // 0x04043DE4-0x04043E18
	}

	[CompilerGenerated]
	private sealed class __c__DisplayClass64_0 // TypeDefIndex: 861
	{
		// Fields
		public Data_Skill_Ability data; // 0x10

		// Constructors
		public __c__DisplayClass64_0(); // 0x0403D5F4-0x0403D5FC

		// Methods
		internal bool _UpdateSkillDescButtonActive_b__0(BuffType b); // 0x04043E18-0x04043E88
	}

	[CompilerGenerated]
	private sealed class __c__DisplayClass96_0 // TypeDefIndex: 862
	{
		// Fields
		public EquipmentSetType setType; // 0x10

		// Constructors
		public __c__DisplayClass96_0(); // 0x0404305C-0x04043064

		// Methods
		internal bool _SetSkillList_b__0(Data_Equipment_SetUniqueSkill d); // 0x04043E88-0x04043EA8
		internal bool _SetSkillList_b__1(Data_Equipment_SetAbility d); // 0x04043EA8-0x04043EC8
	}

	// Constructors
	public PopupEquipmentInfo(); // 0x04043BA8-0x04043CF4

	// Methods
	protected override void OnInit(); // 0x0403CBA8-0x0403CF20
	private void ClickAwakening(); // 0x0403CF20-0x0403CFD0
	private void ClickBreakThrough(); // 0x0403CFD0-0x0403D080
	private void ClickAwakenRing(); // 0x0403D080-0x0403D130
	private void ClickSkillDesc(); // 0x0403D130-0x0403D1D0
	private void UpdateSkillDescText(); // 0x0403D1D0-0x0403D404
	private void UpdateSkillDescButtonActive(); // 0x0403D404-0x0403D5F4
	private void ClickBack(); // 0x0403D5FC-0x0403D7B0
	public void Show(EquipmentInfo info, int presetNumber, bool isOtherInfo = false /* Metadata: 0x0136638C */, bool changeFirstOpenInfo = false /* Metadata: 0x0136638D */); // 0x0403D7B0-0x0403DCE4
	public void OnDataChanged(); // 0x04040B24-0x04040C70
	public void StateClickShowEquipment(); // 0x04040C70-0x04040ED4
	[IDTag(1)]
	public void ShowOtherData(MonsterQuest.ItemType key, int presetNumber = -1 /* Metadata: 0x0136638E */); // 0x04040ED4-0x04041024
	[IDTag(0)]
	public void ShowOtherData(EquipmentInfo info, int presetNumber = -1 /* Metadata: 0x0136638F */); // 0x04041024-0x04041140
	public void ShowWithoutEquipBtns(EquipmentInfo info, int presetNumber = -1 /* Metadata: 0x01366390 */); // 0x04041140-0x040411BC
	protected override UniTask OnHide(); // 0x040411BC-0x04041410
	private void ClearAction(); // 0x0403DCE4-0x0403DD4C
	private void SetNameText(); // 0x0403E5D8-0x0403E698
	private void SetGradeText(); // 0x0403E698-0x0403E7C4
	private void UpdateGradeBGColor(); // 0x0403E7C4-0x0403E844
	private float GetTieredStat(EquipmentStatKind kind); // 0x04041C1C-0x04041EB8
	private void SetAtkText(); // 0x0403E844-0x0403EA64
	private void SetHpText(); // 0x0403EA64-0x0403EC84
	private void SetMpText(); // 0x0403EC84-0x0403EE34
	private void SetEquipmentDisplay(); // 0x0403F2B4-0x0403F55C
	private void SetEquipButtonActive(); // 0x0403F6E4-0x0403F7C4
	private void SetFusionButtonActive(); // 0x0403F7C4-0x0403F95C
	private void SetUnEquipButtonActive(); // 0x0403F95C-0x0403FB2C
	private void SetAwakeningButtonActive(); // 0x0403FB2C-0x0403FC88
	private void SetBreakThroughButtonActive(); // 0x0403FDA8-0x0403FFD4
	private void SetAwakenRingButtonActive(); // 0x0403FC88-0x0403FDA8
	private void ClickEquip(); // 0x04041EB8-0x0404270C
	private void AddEquippedTypeList(EquipmentType type); // 0x0404270C-0x040427E0
	private void ClearEquippedTypeList(); // 0x04041670-0x04041740
	private void ClickUnEquip(); // 0x040427E0-0x04042E20
	private void SetSkillDisplay(); // 0x0403F55C-0x0403F6E4
	private void SetSkillAbilityNameText(); // 0x04042E20-0x04042F7C
	private void SetSkillAbilityText(); // 0x04042F7C-0x0404305C
	private void SetSkillList(MonsterQuest.ItemType itemType); // 0x0403DD4C-0x0403E5D8
	private void StopGradeUpAnimationIE(); // 0x04041740-0x040417D4
	private void CellEquipmentSkillDespawn(); // 0x040419BC-0x04041C1C
	private void ClearSkillCellForceLockState(); // 0x040417D4-0x040419BC
	private void SetAtkSpdActive(); // 0x0403EF88-0x0403F048
	private void SetHpActive(); // 0x0403F048-0x0403F10C
	private void SetMpActive(); // 0x0403F10C-0x0403F1F4
	private void SetAtkActive(); // 0x0403F1F4-0x0403F2B4
	private void SetAtkSpdText(); // 0x0403EE34-0x0403EF88
	public void UpdateAttributeType(); // 0x0403FFD4-0x04040194
	private void UpdateSetListScroll(); // 0x04040194-0x04040640
	private void ClearSetListScroll(); // 0x04041410-0x04041670
	public void OffBox(); // 0x0404373C-0x040437D4
	public void OnBox(); // 0x040437D4-0x04043930
	private void ClickFusion(); // 0x04043930-0x040439F8
	private void UpdateAtkTitleText(); // 0x04040640-0x04040724
	private void UpdateHpTitleText(); // 0x04040724-0x04040808
	private void UpdateMpTitleText(); // 0x04040808-0x040408EC
	private void UpdateCurrentATKIconImage(); // 0x040408EC-0x04040A08
	private void UpdateCurrentHPIconImage(); // 0x04040A08-0x04040B24
	public static MonsterQuest.ItemType SelectEquipmentItemType(IReadOnlyList<MonsterQuest.ItemType> setItemTypeList, EquipmentType equipmentType, PlayerData playerData, bool checkEquipped = true /* Metadata: 0x01366391 */); // 0x04043064-0x0404373C
	[CompilerGenerated]
	private void _Show_b__66_0(); // 0x04043CF4-0x04043D64
	[CompilerGenerated]
	internal static bool _SelectEquipmentItemType_g__ContainsLinear_119_0(IReadOnlyList<MonsterQuest.ItemType> list, MonsterQuest.ItemType value); // 0x040439F8-0x04043B44
	[CompilerGenerated]
	internal static int _SelectEquipmentItemType_g__GetSubGradeSafe_119_1(MonsterQuest.ItemType key); // 0x04043B44-0x04043BA8
	public void __iFixBaseProxy_OnInit(); // 0x04043D64-0x04043D6C
	public UniTask __iFixBaseProxy_OnHide(); // 0x04043D6C-0x04043D74
}

