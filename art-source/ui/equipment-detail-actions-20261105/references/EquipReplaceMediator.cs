using System.Collections.Generic;
using Host_UnityEngine;
using topHero.Protocol;

public class EquipReplaceMediator : TBaseUIMediator<EquipReplacePanelSkin>
{
	public int type;

	public long heroId;

	private EquipsItemVO curEquipItemVo;

	private List<EquipReplaceData> equipBags;

	private const string REPLACE_LIST_SWITCH_KEY = "shaixuanzhongzu";

	private bool hasSameRace;

	public EquipReplaceMediator()
		: base("EquipReplacePanel", "ShowEquipReplacePanel", (string)null)
	{
		RegisterNotificationHandler("ON_EQUIP_TAKE_ON", OnEquipTakeOn, ignoreWhenInActive: true);
		RegisterNotificationHandler("ON_EQUIP_TAKE_OFF", OnEquipTakeOff, ignoreWhenInActive: true);
	}

	protected override void OnCreateView(object data)
	{
		base.OnCreateView(data);
		equipBags = new List<EquipReplaceData>();
		_view.btnSwtich.onClick.AddListener(OnSwitch);
		_view.switchIcon.SetActive(needSameRace());
	}

	protected override void OnShowViewAndRefresh(object data)
	{
		if (data == null)
		{
			HideView();
			return;
		}
		hasSameRace = false;
		curEquipItemVo = data as EquipsItemVO;
		curEquipItemVo.canUpType = CanUpType.None;
		RefreshUI();
		_view.switchBg.SetGrayState(useGray: false);
		if (needSameRace() && !hasSameRace)
		{
			PlayerPrefs.SetInt("shaixuanzhongzu", 0);
			RefreshEquipList();
			_view.switchIcon.SetActive(needSameRace());
			_view.switchBg.SetGrayState(useGray: true);
		}
	}

	public void RefreshUI()
	{
		heroId = curEquipItemVo.heroId;
		if (curEquipItemVo.id == 0)
		{
			type = curEquipItemVo.equipType;
		}
		else
		{
			type = curEquipItemVo.meta.type;
		}
		EquipReplaceData equipReplaceData = new EquipReplaceData();
		equipReplaceData.curEquip = curEquipItemVo;
		equipReplaceData.isCur = true;
		_view.curEquipReplaceRender.data = equipReplaceData;
		RefreshEquipList();
	}

	private void RefreshEquipList()
	{
		equipBags.Clear();
		foreach (EquipsItemVO item in TBaseProxy<EquipmentProxy>.instance.GetAllEquipItem())
		{
			if (item.isEquiped || MetaBase<EquipmentNewMeta, EquipmentNewMetaBuilder>.GetMeta(item.id).type != type || (needSameRace() && MetaBase<UnitMeta, UnitMetaBuilder>.GetMeta(TBaseProxy<HeroProxy>.instance.GetHeroByuId(curEquipItemVo.heroId).heroId).race != item.race))
			{
				continue;
			}
			EquipsItemVO equipsItemVO = new EquipsItemVO(item.id, item.count, item.uId, item.heroId, item.race, item.level, item.breakLevel, initAttr: true, 0, item.showStar, showCanBreakArrow: false, item.showTips, showRed: false, item.showCanUpQuality, item.qualityUp);
			equipsItemVO.tipsHeroId = heroId;
			equipsItemVO.canUpType = CanUpType.EquipTipList;
			equipsItemVO.raceOrder = 0;
			HeroVO heroByuId = TBaseProxy<HeroProxy>.instance.GetHeroByuId(heroId);
			if (heroByuId != null && MetaBase<UnitMeta, UnitMetaBuilder>.GetMeta(heroByuId.heroId).race == equipsItemVO.race)
			{
				equipsItemVO.raceOrder = 1;
				if (!hasSameRace)
				{
					hasSameRace = true;
				}
			}
			EquipReplaceData equipReplaceData = new EquipReplaceData();
			equipReplaceData.curEquip = curEquipItemVo;
			equipReplaceData.equip = equipsItemVO;
			equipReplaceData.isCur = false;
			equipBags.Add(equipReplaceData);
		}
		equipBags.Sort(SortEquip);
		_view.equipBagList.data = equipBags;
	}

	public int SortEquip(EquipReplaceData data1, EquipReplaceData data2)
	{
		EquipsItemVO equip = data1.equip;
		EquipsItemVO equip2 = data2.equip;
		if (equip.power == equip2.power)
		{
			if (equip.quality == equip2.quality)
			{
				return equip2.raceOrder.CompareTo(equip.raceOrder);
			}
			return equip2.power.CompareTo(equip.power);
		}
		return equip2.power.CompareTo(equip.power);
	}

	public void OnSwitch()
	{
		if (hasSameRace)
		{
			bool flag = needSameRace();
			PlayerPrefs.SetInt("shaixuanzhongzu", (!flag) ? 1 : 0);
			_view.switchIcon.SetActive(!flag);
			RefreshEquipList();
		}
		else
		{
			ApplicationFacade.instance.SendNotification("show_notice", Language.GetContent("UI_Equipment_New_18"));
		}
	}

	public void OnEquipTakeOn(object obj)
	{
		GcPutOnEquip gcPutOnEquip = obj as GcPutOnEquip;
		EquipsItemVO equipsItemVOByUid = TBaseProxy<EquipmentProxy>.instance.GetEquipsItemVOByUid(gcPutOnEquip.EquipId);
		EquipsItemVO equipsItemVO = new EquipsItemVO(equipsItemVOByUid.id, equipsItemVOByUid.count, equipsItemVOByUid.uId, equipsItemVOByUid.heroId, equipsItemVOByUid.race, equipsItemVOByUid.level, equipsItemVOByUid.breakLevel, initAttr: true, 0, equipsItemVOByUid.showStar, showCanBreakArrow: false, equipsItemVOByUid.showTips, showRed: false, equipsItemVOByUid.showCanUpQuality, equipsItemVOByUid.qualityUp);
		equipsItemVO.canUpType = CanUpType.None;
		curEquipItemVo = equipsItemVO;
		RefreshUI();
	}

	public void OnEquipTakeOff(object obj)
	{
		EquipsItemVO equipsItemVO = new EquipsItemVO(0, 0L, 0L, heroId);
		equipsItemVO.canUpType = CanUpType.None;
		equipsItemVO.equipType = type;
		curEquipItemVo = equipsItemVO;
		RefreshUI();
	}

	protected override void BeforeHideView()
	{
		base.BeforeHideView();
	}

	protected override void BeforeViewDispose()
	{
		base.BeforeViewDispose();
		_view.btnSwtich.onClick.RemoveListener(OnSwitch);
	}

	public bool needSameRace()
	{
		return PlayerPrefs.GetInt("shaixuanzhongzu", 0) == 1;
	}
}
