using System;
using System.Collections.Generic;
using Host;
using Host_TMPro;
using Host_UnityEngine;
using Host_UnityEngine.UI;

public class CommonEquipTipsSkin : BaseGamePopupView
{
	public TextMeshProUGUI itemName;

	public GameObject item;

	public GameObject equipAttr;

	public GameObject attrRender;

	public UIButton btnEquip;

	public TextMeshProUGUI power;

	public GameObject equipRaceAttr;

	public GameObject raceAttrRender;

	public UIButton btnEquipOff;

	public GameObject powerObj;

	public TextMeshProUGUI suitName;

	public GameObject equipSuit;

	public UIButton btnUp;

	public GameObject breakRed;

	public GameObject attrTitle;

	public GameObject raceAttrTitle;

	public GameObject starUpRed;

	public GameObject canReplaceRed;

	public GameObject qualityRed;

	public new UIButton returnBtn;

	public GameObject equipMaster;

	public UIButton switchBtn;

	public Image powerIcon;

	public GameObject refineAttrGroup;

	public GameObject refineAttrTran;

	public GameObject refineAttrItemGo;

	public GameObject refineHideRoot;

	public UIButton btnRefineBond;

	public Image imgRefineBond;

	public SkinUObjectList<TextMeshProUGUI> suitDesTxts;

	public CommonItemItemRenderer itemRenderer;

	public ListComponent attrList;

	public ListComponent raceAttrList;

	public EquipMasterRender equipMasterRender;

	public ListComponentV2 refineAttrListComp;

	private List<AttrData> _refineAttrVos;

	private int _equipSuitId;

	private int _equipType;

	public CommonEquipTipsSkin(GameObject viewObj)
		: base(viewObj)
	{
		itemName = _viewSkin.GetSingleProperty("itemName", 0) as TextMeshProUGUI;
		item = _viewSkin.GetSingleProperty("item", 1) as GameObject;
		equipAttr = _viewSkin.GetSingleProperty("equipAttr", 2) as GameObject;
		attrRender = _viewSkin.GetSingleProperty("attrRender", 3) as GameObject;
		btnEquip = _viewSkin.GetSingleProperty("btnEquip", 4) as UIButton;
		power = _viewSkin.GetSingleProperty("power", 5) as TextMeshProUGUI;
		equipRaceAttr = _viewSkin.GetSingleProperty("equipRaceAttr", 6) as GameObject;
		raceAttrRender = _viewSkin.GetSingleProperty("raceAttrRender", 7) as GameObject;
		btnEquipOff = _viewSkin.GetSingleProperty("btnEquipOff", 8) as UIButton;
		powerObj = _viewSkin.GetSingleProperty("powerObj", 9) as GameObject;
		suitName = _viewSkin.GetSingleProperty("suitName", 10) as TextMeshProUGUI;
		equipSuit = _viewSkin.GetSingleProperty("equipSuit", 11) as GameObject;
		btnUp = _viewSkin.GetSingleProperty("btnUp", 12) as UIButton;
		breakRed = _viewSkin.GetSingleProperty("breakRed", 13) as GameObject;
		attrTitle = _viewSkin.GetSingleProperty("attrTitle", 14) as GameObject;
		raceAttrTitle = _viewSkin.GetSingleProperty("raceAttrTitle", 15) as GameObject;
		starUpRed = _viewSkin.GetSingleProperty("starUpRed", 16) as GameObject;
		canReplaceRed = _viewSkin.GetSingleProperty("canReplaceRed", 17) as GameObject;
		qualityRed = _viewSkin.GetSingleProperty("qualityRed", 18) as GameObject;
		returnBtn = _viewSkin.GetSingleProperty("returnBtn", 19) as UIButton;
		equipMaster = _viewSkin.GetSingleProperty("equipMaster", 20) as GameObject;
		switchBtn = _viewSkin.GetSingleProperty("switchBtn", 21) as UIButton;
		powerIcon = _viewSkin.GetSingleProperty("powerIcon", 22) as Image;
		refineAttrGroup = _viewSkin.GetSingleProperty("refineAttrGroup", 23) as GameObject;
		refineAttrTran = _viewSkin.GetSingleProperty("refineAttrTran", 24) as GameObject;
		refineAttrItemGo = _viewSkin.GetSingleProperty("refineAttrItemGo", 25) as GameObject;
		refineHideRoot = _viewSkin.GetSingleProperty("refineHideRoot", 26) as GameObject;
		btnRefineBond = _viewSkin.GetSingleProperty("btnRefineBond", 27) as UIButton;
		imgRefineBond = _viewSkin.GetSingleProperty("imgRefineBond", 28) as Image;
		suitDesTxts = new SkinUObjectList<TextMeshProUGUI>(_viewSkin, "suitDesTxts", 0);
		if (refineHideRoot != null)
		{
			refineHideRoot.SetActive(value: false);
		}
		if (refineAttrGroup != null)
		{
			refineAttrGroup.SetActive(value: false);
		}
		itemRenderer = new CommonItemItemRenderer();
		itemRenderer.Replace(item);
		itemRenderer.btn.gameObject.SetActive(value: false);
		equipMasterRender = new EquipMasterRender();
		equipMasterRender.Replace(equipMaster);
		attrList = new ListComponent(equipAttr, equipAttr, null, attrRender);
		raceAttrList = new ListComponent(equipRaceAttr, equipRaceAttr, null, raceAttrRender);
		refineAttrListComp = new ListComponentV2(refineAttrTran, refineAttrTran, null, refineAttrItemGo);
		refineAttrListComp.itemFactory = new GenericItemRendererFactory<EquipRefineAttr>();
	}

	public override void Dispose()
	{
		itemRenderer.Dispose();
		attrList.Dispose();
		raceAttrList.Dispose();
		equipMasterRender?.Dispose();
		equipMasterRender = null;
		refineAttrListComp?.Dispose();
		refineAttrListComp = null;
		_refineAttrVos = null;
		base.Dispose();
	}

	public void OpenRefineBond()
	{
		ApplicationFacade.instance.SendNotification("show_forge2_refine_bond_tips_panel", (btnRefineBond.transform.position, _equipSuitId, _equipType, 2, true));
	}

	public void ShowRefineAttr(bool isShowSuit, bool isActiveSuit, int equipSuitId, int equipType)
	{
		_equipSuitId = equipSuitId;
		_equipType = equipType;
		if (!isShowSuit || equipSuitId <= 0 || equipType <= 0 || !TBaseProxy<EquipmentProxy>.instance.IsOpenForgeRefine)
		{
			if (refineAttrGroup != null)
			{
				refineAttrGroup.SetActive(value: false);
			}
			return;
		}
		if (_refineAttrVos == null)
		{
			_refineAttrVos = new List<AttrData>();
		}
		_refineAttrVos.Clear();
		HeroEquipSuitRefiningSlotVO forgeRefineSlotInfo = TBaseProxy<EquipmentProxy>.instance.GetForgeRefineSlotInfo(equipSuitId, equipType);
		int[] attrIndexIdArr = EquipmentSuitRefineMeta.GetAttrIndexIdArr(equipSuitId, equipType);
		if (attrIndexIdArr != null && forgeRefineSlotInfo != null)
		{
			foreach (int attrIndexId in attrIndexIdArr)
			{
				EquipmentSuitAttributeMeta meta = MetaBase<EquipmentSuitAttributeMeta, EquipmentSuitAttributeMetaBuilder>.GetMeta(attrIndexId);
				if (meta != null)
				{
					forgeRefineSlotInfo.GetAttrValueByAttrId(attrIndexId, out var validValue, out var _, out var _, out var _, out var _, out var _, out var _);
					if (validValue > 0)
					{
						AttrData attrData = new AttrData
						{
							attrId = meta.attribute,
							value = validValue
						};
						_refineAttrVos.Add(attrData);
					}
				}
			}
		}
		bool flag = _refineAttrVos.Count > 0;
		refineAttrListComp.data = _refineAttrVos;
		if (refineAttrGroup != null)
		{
			refineAttrGroup.SetActive(flag);
		}
		if (flag)
		{
			int forgeRefineQualityBySuitId = TBaseProxy<EquipmentProxy>.instance.GetForgeRefineQualityBySuitId(equipSuitId);
			bool flag2 = forgeRefineQualityBySuitId >= 1;
			if (btnRefineBond != null)
			{
				btnRefineBond.gameObject.SetActive(flag2 & isActiveSuit);
			}
			if (flag2)
			{
				int val = forgeRefineQualityBySuitId;
				val = Math.Max(1, val);
				val = Math.Min(6, val);
				SpriteAtlasWrapper.SetSpriteToImageAsync("Atlas/UI_Common_V2", $"icon_suit_bonds_{val}", imgRefineBond);
			}
		}
	}
}
