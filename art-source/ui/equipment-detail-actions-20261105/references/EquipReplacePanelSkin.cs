using Host;
using Host_SuperScrollView;
using Host_UnityEngine;
using Host_UnityEngine.UI;

public class EquipReplacePanelSkin : BaseGamePopupView
{
	public new UIButton returnBtn;

	public LoopGridView list;

	public GameObject curEquip;

	public UIButton btnSwtich;

	public GameObject switchIcon;

	public Image switchBg;

	public ReuseGridComponent<EquipReplaceRender> equipBagList;

	public EquipReplaceRender curEquipReplaceRender;

	public EquipReplacePanelSkin(GameObject viewObj)
		: base(viewObj)
	{
		returnBtn = _viewSkin.GetSingleProperty("returnBtn", 0) as UIButton;
		list = _viewSkin.GetSingleProperty("list", 1) as LoopGridView;
		curEquip = _viewSkin.GetSingleProperty("curEquip", 2) as GameObject;
		btnSwtich = _viewSkin.GetSingleProperty("btnSwtich", 3) as UIButton;
		switchIcon = _viewSkin.GetSingleProperty("switchIcon", 4) as GameObject;
		switchBg = _viewSkin.GetSingleProperty("switchBg", 5) as Image;
		equipBagList = new ReuseGridComponent<EquipReplaceRender>(list);
		curEquipReplaceRender = new EquipReplaceRender();
		curEquipReplaceRender.Replace(curEquip);
	}

	public override void Dispose()
	{
		equipBagList.Dispose();
		curEquipReplaceRender.Dispose();
		base.Dispose();
	}
}
