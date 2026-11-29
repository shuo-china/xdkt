/*
 * Generated code file by Il2CppInspector - http://www.djkaty.com - https://github.com/djkaty
 */

using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.CompilerServices;
using IFix.Core;
using MonsterQuest;
using UnityEngine;
using UnityEngine.Events;
using UnityEngine.UI;

// Image 0: Assembly-CSharp.dll - Assembly: Assembly-CSharp, Version=0.0.0.0, Culture=neutral, PublicKeyToken=null - Types 0-8708

public sealed class PartWorldPlayerImage : ObjectBase // TypeDefIndex: 7083
{
	// Fields
	private static Material _defaultSpriteMat; // 0x00
	public Image imgShadow; // 0x48
	public GButton btnClick; // 0x50
	public WorldUnitToUI worldUnitToUI; // 0x58
	public UnityEngine.Transform keepRotationTransform; // 0x60
	public float rootScale; // 0x68
	public bool ignoreDisable; // 0x6C
	public CostumeData lastSetCostumeData; // 0x70
	public MonsterQuest.ItemType lastSetWeaponItemType; // 0x78
	public MonsterQuest.ItemType lastSetMount; // 0x7C
	public EquipmentBaseType lastSetArmorBaseType; // 0x80
	public Rect area; // 0x84
	public Rect[] obstacles; // 0x98
	public Action<MonsterQuest.ItemType, Vector2> moveAction; // 0xA0
	public int moveSpeed; // 0xA8
	public int minIdleTime; // 0xAC
	public int maxIdleTime; // 0xB0
	private ZUnit _unit; // 0xB8
	private CostumeData _costumeData; // 0xC0
	private CostumeData _myCostumeData; // 0xC8

	// Properties
	public ZUnit Unit { get; } // 0x03BC4E58-0x03BC4EA0 

	// Nested types
	[CompilerGenerated]
	private sealed class _AutoMoveToAreaIE_d__40 : IEnumerator<float> // TypeDefIndex: 7082
	{
		// Fields
		private int __1__state; // 0x10
		private float __2__current; // 0x14
		public PartWorldPlayerImage __4__this; // 0x18
		private float _time_5__2; // 0x20
		private float _startTime_5__3; // 0x24
		private MonsterQuest.ItemType _mountType_5__4; // 0x28
		private RectTransform _rt_5__5; // 0x30
		private Vector2 _moveDir_5__6; // 0x38

		// Properties
		float IEnumerator<System.Single>.Current { [DebuggerHidden] get; } // 0x03BC8098-0x03BC80A0 
		object IEnumerator.Current { [DebuggerHidden] get; } // 0x03BC80D8-0x03BC8100 

		// Constructors
		[DebuggerHidden]
		public _AutoMoveToAreaIE_d__40(int __1__state); // 0x03BC6DE4-0x03BC6E0C

		// Methods
		[DebuggerHidden]
		void IDisposable.Dispose(); // 0x03BC7C94-0x03BC7C98
		private bool MoveNext(); // 0x03BC7C98-0x03BC8098
		[DebuggerHidden]
		void IEnumerator.Reset(); // 0x03BC80A0-0x03BC80D8
	}

	// Constructors
	public PartWorldPlayerImage(); // 0x03BC7C68-0x03BC7C8C

	// Methods
	public void OnEnable(); // 0x03BC4EA0-0x03BC4F60
	public void OnDisable(); // 0x03BC513C-0x03BC51A0
	protected override void OnDeSpawn(); // 0x03BC51A0-0x03BC5314
	public void PlayAnimation(AnimationType type, bool ignoreSameAnimSkip = true /* Metadata: 0x013695A1 */); // 0x03BC53B8-0x03BC5448
	[IDTag(0)]
	public void Set(CostumeData costumeData, MonsterQuest.ItemType weaponItemType, EquipmentBaseType armorBaseType, MonsterQuest.ItemType mount = MonsterQuest.ItemType.None /* Metadata: 0x013695A2 */); // 0x03BC4F60-0x03BC513C
	[IDTag(1)]
	public void Set(UserAppearanceInfo info, EquipmentBaseType armorBaseType, MonsterQuest.ItemType mount = MonsterQuest.ItemType.None /* Metadata: 0x013695A3 */); // 0x03BC5F04-0x03BC5FE0
	public void SetMy(int presetNumber, bool hideMount = true /* Metadata: 0x013695A4 */); // 0x03BC5FE0-0x03BC629C
	public void ChangeWeapon(MonsterQuest.ItemType weaponItemType, bool forceNotSoulWeapon = false /* Metadata: 0x013695A5 */, bool checkCostume = false /* Metadata: 0x013695A6 */); // 0x03BC629C-0x03BC63F8
	private void ResetAnimation(WeaponType weaponType); // 0x03BC63F8-0x03BC6510
	public void ChangeMount(MonsterQuest.ItemType mount); // 0x03BC6510-0x03BC65E4
	public void ChangeCostume(ItemDisplayGroup costumeType, MonsterQuest.ItemType item, MonsterQuest.ItemType forceWeapon = MonsterQuest.ItemType.None /* Metadata: 0x013695A7 */); // 0x03BC65E4-0x03BC66C8
	public void SetButton(UnityAction clickAction); // 0x03BC69DC-0x03BC6A58
	public void ButtonEnable(bool isOn); // 0x03BC5E94-0x03BC5F04
	public void SetActiveEquipmentDisplay(bool isOn); // 0x03BC6A58-0x03BC6AB8
	public void SetWidthAndHeight(float width, float height); // 0x03BC6B20-0x03BC6BF0
	public MonsterQuest.ItemType GetMount(); // 0x03BC6BF0-0x03BC6C58
	public void StartAutoMoveToArea(Rect areaRect); // 0x03BC6C58-0x03BC6D40
	public void StopAutoMoveToArea(); // 0x03BC5314-0x03BC53B8
	[IteratorStateMachine(typeof(_AutoMoveToAreaIE_d__40))]
	public IEnumerator<float> AutoMoveToAreaIE(); // 0x03BC6D40-0x03BC6DE4
	public Vector2 GetRandomPos(); // 0x03BC6E0C-0x03BC6F40
	private bool IsInObstacle(Vector2 pos); // 0x03BC6F40-0x03BC70D8
	private bool TryGetReachablePos(Vector2 from, out Vector2 result); // 0x03BC70D8-0x03BC7220
	public Vector2 GetFreePosInArea(Rect bound); // 0x03BC731C-0x03BC7470
	public void SnapOutOfObstacle(); // 0x03BC7470-0x03BC7670
	private bool IsSegmentBlocked(Vector2 from, Vector2 to); // 0x03BC7220-0x03BC731C
	private static bool SegmentIntersectsRect(Vector2 p0, Vector2 p1, Rect r); // 0x03BC7670-0x03BC7820
	private static bool ClipTest(float p, float q, ref float t0, ref float t1); // 0x03BC7820-0x03BC795C
	public void FaceTowardX(float targetX); // 0x03BC795C-0x03BC7A1C
	private void SetFlip(Vector2 dir); // 0x03BC7A1C-0x03BC7B94
	public void ToggleShow(bool show); // 0x03BC7B94-0x03BC7C10
	public void SetUnit(CostumeData costumeData, MonsterQuest.ItemType weaponItemType, MonsterQuest.ItemType mount, EquipmentBaseType armorBaseType); // 0x03BC5508-0x03BC5E94
	private void SetCostumeData(CostumeData costumeData); // 0x03BC5448-0x03BC5508
	private void ChangeCostumeUnit(ItemDisplayGroup costumeType, MonsterQuest.ItemType item, MonsterQuest.ItemType forceWeapon = MonsterQuest.ItemType.None /* Metadata: 0x013695A8 */); // 0x03BC66C8-0x03BC69DC
	private void ActiveEquipmentDisplay(bool isOn); // 0x03BC6AB8-0x03BC6B20
	public void SetMountDim(); // 0x03BC7C10-0x03BC7C68
	public void __iFixBaseProxy_OnDeSpawn(); // 0x03BC7C8C-0x03BC7C94
}

