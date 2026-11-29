using System.Collections.Generic;
using Host_TMPro;
using Host_UnityEngine;
using topHero.Protocol;

public class CommonEquipTipsMediator : TBaseUIMediator<CommonEquipTipsSkin>
{
	private EquipsItemVO commonItem;

	private Dictionary<int, long> _equipDic = new Dictionary<int, long>();

	public CommonEquipTipsMediator()
		: base("equip_tips_panel", "show_equip_tips_panel", (string)null)
	{
		RegisterNotificationHandler("on_equip_star_up", UpdateHeroEquip, ignoreWhenInActive: true);
		RegisterNotificationHandler("on_equip_break", UpdateHeroEquip, ignoreWhenInActive: true);
		RegisterNotificationHandler("ON_EQUIP_TAKE_ON", OnEquipTakeOn, ignoreWhenInActive: true);
		RegisterNotificationHandler("ON_EQUIP_TAKE_OFF", OnEquipTakeOff, ignoreWhenInActive: true);
		RegisterNotificationHandler("ON_EQUIP_UP", OnUpQuality, ignoreWhenInActive: true);
		RegisterNotificationHandler("update_forge_refine", UpdateHeroEquip, ignoreWhenInActive: true);
	}

	protected override void OnCreateView(object data)
	{
		_view.attrList.itemFactory = new GenericItemRendererFactory<EquipAttrRender>();
		_view.raceAttrList.itemFactory = new GenericItemRendererFactory<RaceAttrRender>();
		_view.btnEquip.onClick.AddListener(EquipEquip);
		_view.btnEquipOff.onClick.AddListener(EquipOf);
		_view.btnUp.onClick.AddListener(OnUp);
		_view.btnRefineBond.onClick.AddListener(OnClickRefineBond);
		_view.switchBtn.onClick.AddListener(OnClickSwitchBtn);
	}

	public void OnClickSwitchBtn()
	{
		ForgeMainPanelMediator.JumpForgeType(EForgeFuncPanelType.Transform, commonItem);
	}

	protected override void OnShowViewAndRefresh(object data)
	{
		if (data == null)
		{
			HideView();
			return;
		}
		EquipsItemVO equipsItemVO = data as EquipsItemVO;
		commonItem = new EquipsItemVO(equipsItemVO.id, equipsItemVO.count, equipsItemVO.uId, equipsItemVO.heroId, equipsItemVO.race, equipsItemVO.level, equipsItemVO.breakLevel, initAttr: true, 0, equipsItemVO.showStar, showCanBreakArrow: false, equipsItemVO.showTips, showRed: false, equipsItemVO.showCanUpQuality, equipsItemVO.qualityUp);
		commonItem.showHeroIcon = true;
		commonItem.canUpType = CanUpType.None;
		InitPanel();
		UpdateSwitchBtn();
	}

	private void UpdateSwitchBtn()
	{
		if (!TBaseProxy<SwitchProxy>.instance.IsContainSwitchName("equip_swap"))
		{
			_view.switchBtn.gameObject.SetActive(value: false);
			return;
		}
		bool active = false;
		int[][] equipment_swap_cost = Settings.equipment_swap_cost;
		for (int i = 0; i < equipment_swap_cost.Length; i++)
		{
			int num = equipment_swap_cost[i][0];
			if (num == 6)
			{
				active = !TBaseProxy<SwitchProxy>.instance.IsContainSwitchName("numercial_new");
			}
			else if (commonItem.quality == num)
			{
				active = true;
				break;
			}
		}
		_view.switchBtn.gameObject.SetActive(active);
	}

	protected override void BeforeHideView()
	{
		ApplicationFacade.instance.SendNotification("hide_forge2_refine_bond_tips_panel");
		base.BeforeHideView();
	}

	protected override void BeforeViewDispose()
	{
		base.BeforeViewDispose();
		_view.equipMasterRender?.Release();
		_view.btnEquip.onClick.RemoveListener(EquipEquip);
		_view.btnEquipOff.onClick.RemoveListener(EquipOf);
		_view.btnUp.onClick.RemoveListener(OnUp);
		_view.btnRefineBond.onClick.RemoveListener(OnClickRefineBond);
		_view.switchBtn.onClick.RemoveListener(OnClickSwitchBtn);
	}

	public void InitPanel()
	{
		bool flag = commonItem.uId > 0;
		EquipmentNewMeta meta = MetaBase<EquipmentNewMeta, EquipmentNewMetaBuilder>.GetMeta(commonItem.id);
		List<AttrData> attrs = commonItem.attrs;
		List<RaceAttrData> raceAttrs = commonItem.raceAttrs;
		Dictionary<int, EquipmentSuitMeta> suitMetaByGroupId = EquipmentSuitMeta.GetSuitMetaByGroupId(commonItem.suit_id);
		int suitNum = commonItem.suitNum;
		bool isEquiped = commonItem.isEquiped;
		_view.itemName.text = Language.GetContent(meta.name);
		_view.itemRenderer.data = commonItem;
		_view.equipAttr.SetActive(attrs.Count > 0);
		_view.equipRaceAttr.SetActive(raceAttrs.Count > 0);
		_view.powerObj.SetActive(value: true);
		List<AttrData> list = AddDisPlayAttr(attrs);
		_view.attrList.data = list;
		_view.raceAttrList.data = raceAttrs;
		_view.attrTitle.SetActive(list.Count > 0);
		_view.raceAttrTitle.SetActive(raceAttrs.Count > 0);
		_view.power.text = PowerV2Utils.DealPowerV2WithIcon(commonItem.power, commonItem.power, canGetPowerV2: false, _view.powerIcon).ToString();
		_view.btnEquipOff.gameObject.SetActive(isEquiped);
		_view.btnEquip.gameObject.SetActive(isEquiped);
		_view.canReplaceRed.SetActive(isEquiped && TBaseProxy<EquipmentProxy>.instance.HasBetterEquipment(commonItem.uId));
		_view.btnUp.gameObject.SetActive((meta.born_Lv == -1) & flag);
		_view.starUpRed.SetActive(!commonItem.IsMaxLevel() && TBaseProxy<EquipmentProxy>.instance.CheckCanStarUp(commonItem.uId));
		_view.qualityRed.SetActive(commonItem.IsMaxBreakLv() && MetaBase<EquipmentUpgradeMeta, EquipmentUpgradeMetaBuilder>.HasMeta(commonItem.id));
		bool active = commonItem.IsNeedBreak() && TBaseProxy<EquipmentProxy>.instance.CheckCanBreak(commonItem.uId);
		_view.breakRed.SetActive(active);
		bool active2 = suitMetaByGroupId.Count > 0;
		_view.equipSuit.gameObject.SetActive(active2);
		_view.ShowRefineAttr(isShowSuit: true, suitNum >= 4, meta.suit_group, meta.type);
		for (int i = 0; i < _view.suitDesTxts.length; i++)
		{
			_view.suitDesTxts[i].gameObject.SetActive(value: false);
		}
		int num = 0;
		foreach (KeyValuePair<int, EquipmentSuitMeta> item in suitMetaByGroupId)
		{
			_view.suitName.gameObject.SetActive(value: true);
			_view.suitDesTxts[num].gameObject.SetActive(value: true);
			int key = item.Key;
			_view.suitName.text = Language.GetContent("UI_Equipment_tips_5", Language.GetContent(item.Value.name), suitNum.ToString(), key.ToString());
			string content = Language.GetContent(item.Value.desc);
			TextMeshProUGUI textMeshProUGUI = _view.suitDesTxts[num];
			Transform transform = textMeshProUGUI.transform;
			GameObject gameObject = transform.Find("check").gameObject;
			TextMeshProUGUI component = transform.Find("value").GetComponent<TextMeshProUGUI>();
			if (suitNum >= key)
			{
				gameObject.SetActive(value: true);
				component.text = Language.GetContent("citybuilding_DIY_suit_1", $"<color=#3B291D>{key}</color>");
				content = $"<color=#3B291D>{content}</color>";
			}
			else
			{
				gameObject.SetActive(value: false);
				component.text = Language.GetContent("citybuilding_DIY_suit_1", $"<color=#3B291D>{key}</color>");
				content = $"<color=#9C8271>{content}</color>";
			}
			textMeshProUGUI.text = content;
			num++;
		}
		_view.equipMasterRender.SetData(showChangePopPanel: false, commonItem, EEquipMasterType.Break, showBtn: false, isCommon: true);
	}

	public void EquipEquip()
	{
		ApplicationFacade.instance.SendNotification("ShowEquipReplacePanel", commonItem);
	}

	public void EquipOf()
	{
		HideView();
		EquipsItemVO equipsItemVOByUid = TBaseProxy<EquipmentProxy>.instance.GetEquipsItemVOByUid(commonItem.uId);
		CgPutOffEquip message = new CgPutOffEquip(equipsItemVOByUid.uId, equipsItemVOByUid.heroId);
		NetFacade.instance.SendMessage(message);
	}

	public void UpdateHeroEquip(object obj = null)
	{
		if (commonItem != null && commonItem.uId > 0)
		{
			EquipsItemVO equipsItemVOByUid = TBaseProxy<EquipmentProxy>.instance.GetEquipsItemVOByUid(commonItem.uId);
			if (equipsItemVOByUid != null)
			{
				commonItem.level = equipsItemVOByUid.level;
				commonItem.breakLevel = equipsItemVOByUid.breakLevel;
				commonItem.InitAttr();
				InitPanel();
			}
		}
	}

	public void OnUp()
	{
		SendNotification("show_equip_up_panel", commonItem);
		HideView();
	}

	public void OnEquipTakeOff(object obj)
	{
		HideView();
	}

	private void OnClickRefineBond()
	{
		_view.OpenRefineBond();
	}

	public void OnEquipTakeOn(object obj)
	{
		GcPutOnEquip gcPutOnEquip = obj as GcPutOnEquip;
		EquipsItemVO equipsItemVOByUid = TBaseProxy<EquipmentProxy>.instance.GetEquipsItemVOByUid(gcPutOnEquip.EquipId);
		EquipsItemVO equipsItemVO = new EquipsItemVO(equipsItemVOByUid.id, equipsItemVOByUid.count, equipsItemVOByUid.uId, equipsItemVOByUid.heroId, equipsItemVOByUid.race, equipsItemVOByUid.level, equipsItemVOByUid.breakLevel, initAttr: true, 0, equipsItemVOByUid.showStar, showCanBreakArrow: false, equipsItemVOByUid.showTips, showRed: false, equipsItemVOByUid.showCanUpQuality, equipsItemVOByUid.qualityUp);
		equipsItemVO.canUpType = CanUpType.None;
		equipsItemVO.showHeroIcon = true;
		commonItem = equipsItemVO;
		InitPanel();
	}

	public void OnUpQuality(object obj)
	{
		GcEquipQualityUp gcEquipQualityUp = obj as GcEquipQualityUp;
		EquipsItemVO equipsItemVOByUid = TBaseProxy<EquipmentProxy>.instance.GetEquipsItemVOByUid(gcEquipQualityUp.NewEquipId);
		EquipsItemVO equipsItemVO = new EquipsItemVO(equipsItemVOByUid.id, equipsItemVOByUid.count, equipsItemVOByUid.uId, equipsItemVOByUid.heroId, equipsItemVOByUid.race, equipsItemVOByUid.level, equipsItemVOByUid.breakLevel, initAttr: true, 0, equipsItemVOByUid.showStar, showCanBreakArrow: false, equipsItemVOByUid.showTips, showRed: false, equipsItemVOByUid.showCanUpQuality, equipsItemVOByUid.qualityUp);
		equipsItemVO.showHeroIcon = true;
		equipsItemVO.canUpType = CanUpType.None;
		commonItem = equipsItemVO;
		InitPanel();
	}

	public List<AttrData> AddDisPlayAttr(List<AttrData> attr)
	{
		attr = ((attr != null) ? attr : new List<AttrData>());
		List<AttrData> list = new List<AttrData>();
		for (int i = 0; i < attr.Count; i++)
		{
			attr[i].showBreakAttrAddValue = true;
			list.Add(attr[i]);
		}
		return list;
	}
}
