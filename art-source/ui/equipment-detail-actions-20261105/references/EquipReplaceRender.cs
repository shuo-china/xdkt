using Host;
using Host_UnityEngine;
using topHero.Protocol;

public class EquipReplaceRender : BaseScriptItemRendererView
{
	public GameObject item;

	public UIText name;

	public GameObject powerIcon;

	public UIText power;

	public UIText powerAdd;

	public GameObject up;

	public GameObject down;

	public UIButton btnTakeOff;

	public UIButton btnTakeOn;

	public UIText btnName;

	public CommonItemItemRenderer commonItemItemRenderer;

	public EquipReplaceData equipReplaceData;

	public override object data
	{
		get
		{
			return equipReplaceData;
		}
		set
		{
			equipReplaceData = value as EquipReplaceData;
			Refresh();
		}
	}

	public override void Replace(GameObject viewObj)
	{
		base.Replace(viewObj);
		item = _viewSkin.GetSingleProperty("item", 0) as GameObject;
		name = _viewSkin.GetSingleProperty("name", 1) as UIText;
		powerIcon = _viewSkin.GetSingleProperty("powerIcon", 2) as GameObject;
		power = _viewSkin.GetSingleProperty("power", 3) as UIText;
		powerAdd = _viewSkin.GetSingleProperty("powerAdd", 4) as UIText;
		up = _viewSkin.GetSingleProperty("up", 5) as GameObject;
		down = _viewSkin.GetSingleProperty("down", 6) as GameObject;
		btnTakeOff = _viewSkin.GetSingleProperty("btnTakeOff", 7) as UIButton;
		btnTakeOn = _viewSkin.GetSingleProperty("btnTakeOn", 8) as UIButton;
		btnName = _viewSkin.GetSingleProperty("btnName", 9) as UIText;
		btnTakeOn.onClick.RemoveAllListeners();
		btnTakeOn.onClick.AddListener(OnTakeOn);
		btnTakeOff.onClick.RemoveAllListeners();
		btnTakeOff.onClick.AddListener(OnTakeOff);
		commonItemItemRenderer = new CommonItemItemRenderer();
		commonItemItemRenderer.Replace(item);
	}

	public override void Refresh()
	{
		if (equipReplaceData != null)
		{
			Renderer();
		}
	}

	public bool CheckActiveRaceAttr()
	{
		return equipReplaceData.equip.GetIsActiveRaceAttrByHeroId(equipReplaceData.curEquip.heroId);
	}

	public void Renderer()
	{
		string text = "";
		if (equipReplaceData.isCur)
		{
			btnTakeOn.gameObject.SetActive(value: false);
			commonItemItemRenderer.data = equipReplaceData.curEquip;
			if (equipReplaceData.curEquip.id == 0)
			{
				btnTakeOff.gameObject.SetActive(value: false);
				powerIcon.SetActive(value: false);
				name.text = "";
			}
			else
			{
				btnTakeOff.gameObject.SetActive(value: true);
				name.text = equipReplaceData.curEquip.name;
				powerIcon.SetActive(value: true);
				power.text = equipReplaceData.curEquip.power.ToString();
				powerAdd.gameObject.SetActive(value: false);
			}
			return;
		}
		btnTakeOff.gameObject.SetActive(value: false);
		btnTakeOn.gameObject.SetActive(value: true);
		commonItemItemRenderer.data = equipReplaceData.equip;
		name.text = equipReplaceData.equip.name;
		int equipPower = EquipUtils.GetEquipPower(equipReplaceData.equip.id, equipReplaceData.equip.level, equipReplaceData.equip.breakLevel, CheckActiveRaceAttr());
		power.text = equipPower.ToString();
		if (equipReplaceData.curEquip.id == 0)
		{
			text = Language.GetContent("UI_Common_Btn_002");
			powerAdd.gameObject.SetActive(value: false);
		}
		else
		{
			text = Language.GetContent("equipment_change");
			int num = equipPower - equipReplaceData.curEquip.power;
			powerAdd.gameObject.SetActive(num != 0);
			if (num > 0)
			{
				powerAdd.text = Language.GetContent(Settings.ui_color_green_dark, num.ToString());
			}
			if (num < 0)
			{
				powerAdd.text = Language.GetContent(Settings.ui_color_red, num.ToString());
			}
			up.SetActive(num > 0);
			down.SetActive(num < 0);
		}
		btnName.text = text;
	}

	public void OnTakeOn()
	{
		if (equipReplaceData.equip != null)
		{
			EquipsItemVO curEquip = equipReplaceData.curEquip;
			if (curEquip != null && curEquip.heroId > 0)
			{
				CgPutOnEquip message = new CgPutOnEquip(equipReplaceData.equip.uId, equipReplaceData.curEquip.heroId);
				NetFacade.instance.SendMessage(message);
				AudioFacade.PlayOnce("UI_Equipment_changed");
			}
		}
	}

	public void OnTakeOff()
	{
		EquipsItemVO curEquip = equipReplaceData.curEquip;
		if (curEquip != null && curEquip.heroId > 0)
		{
			CgPutOffEquip message = new CgPutOffEquip(equipReplaceData.curEquip.uId, equipReplaceData.curEquip.heroId);
			NetFacade.instance.SendMessage(message);
		}
	}

	public override void Dispose()
	{
		btnTakeOn.onClick.RemoveListener(OnTakeOn);
		btnTakeOff.onClick.RemoveListener(OnTakeOff);
		base.Dispose();
	}
}
