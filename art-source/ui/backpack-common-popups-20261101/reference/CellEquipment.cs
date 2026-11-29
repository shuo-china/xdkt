/*
 * Generated code file by Il2CppInspector - http://www.djkaty.com - https://github.com/djkaty
 */

using System;
using System.Diagnostics;
using System.Runtime.CompilerServices;
using MonsterQuest;
using UnityEngine;
using UnityEngine.UI;

// Image 0: Assembly-CSharp.dll - Assembly: Assembly-CSharp, Version=0.0.0.0, Culture=neutral, PublicKeyToken=null - Types 0-8708

public sealed class CellEquipment : ScrollCellBase<EquipmentInfo> // TypeDefIndex: 6601
{
	// Fields
	public RectTransform rtRedDotIcon; // 0x68
	public RectTransform rtEquipped; // 0x70
	public GameObject goReddot; // 0x78
	public GameObject goSelected; // 0x80
	public EquipmentDisplay equipmentDisplay; // 0x88
	public GButton btnEquipmentClick; // 0x90
	public Image imgReddot; // 0x98
	private bool _isInit; // 0xA0
	private bool _isOtherInfo; // 0xA1
	private bool _isEquipSlot; // 0xA2
	[CompilerGenerated]
	private static int _CellEquipmentPresetNumber_k__BackingField; // 0x00

	// Properties
	private EquipmentType EquipmentType { get; } // 0x03AC5D18-0x03AC5DD8 
	private int Count { get; } // 0x03AC5DD8-0x03AC5F60 
	public static int CellEquipmentPresetNumber { [CompilerGenerated] get; [CompilerGenerated] set; } // 0x03AC5F60-0x03AC5FA8 0x03AC5FA8-0x03AC5FF4

	// Constructors
	public CellEquipment(); // 0x03AC752C-0x03AC7574

	// Methods
	public override void Init(); // 0x03AC5FF4-0x03AC6138
	public override void UpdateData(EquipmentInfo equipmentInfo); // 0x03AC6270-0x03AC63DC
	public void SetEmpty(EquipmentType type); // 0x03AC6DA0-0x03AC6EC0
	public void SetOtherInfo(bool isOtherInfo); // 0x03AC63DC-0x03AC643C
	public void SetEquipSlot(bool isEquipSlot); // 0x03AC6F60-0x03AC6FC0
	public void RefreshReddot(); // 0x03AC6B00-0x03AC6DA0
	private void SetRodDotIcon(); // 0x03AC643C-0x03AC679C
	public void OnClickEquipment(); // 0x03AC6FC0-0x03AC7390
	private void UpdateEquippedActive(); // 0x03AC679C-0x03AC69FC
	public void SetEquippedActive(bool active); // 0x03AC6EC0-0x03AC6F60
	private void OnDisable(); // 0x03AC7390-0x03AC73E4
	private void SetCountText(); // 0x03AC69FC-0x03AC6B00
	public void SetEnabledCountText(bool enabled); // 0x03AC6138-0x03AC61A0
	public void SetLevelText(); // 0x03AC73E4-0x03AC752C
	public void SetEnableLevelText(bool enabled); // 0x03AC61A0-0x03AC6208
	public void SetDimActive(bool active); // 0x03AC6208-0x03AC6270
	public void __iFixBaseProxy_Init(); // 0x03AC7574-0x03AC757C
}

