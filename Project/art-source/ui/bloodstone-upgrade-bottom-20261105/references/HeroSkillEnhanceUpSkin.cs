using Host;
using Host_UnityEngine;
using Host_UnityEngine.UI;

public class HeroSkillEnhanceUpSkin : BaseGamePopupView
{
	public new UIButton returnBtn;

	public GameObject title;

	public GameObject skillRender;

	public UIText skillLevel;

	public UIText skillName;

	public UIText skillDes;

	public GameObject skillStarRoot;

	public GameObject skillStarItem;

	public GameObject skillStarList;

	public GameObject skillLevelInfoItem;

	public GameObject skillLevelInfoRoot;

	public GameObject costItemRender;

	public UIText costLabel;

	public UIButton upGradeBtn;

	public UIText fullLevelTips;

	public ScrollRect skillLevelInfoScroll;

	public GameObject costRoot;

	public GameObject redPoint;

	public CommonSkillRender skillItem;

	public CommonItemItemRenderer costItem;

	public ListComponent starLevelDesComponent;

	public HeroSkillEnhanceUpSkin(GameObject viewObj)
		: base(viewObj)
	{
		returnBtn = _viewSkin.GetSingleProperty("returnBtn", 0) as UIButton;
		title = _viewSkin.GetSingleProperty("title", 1) as GameObject;
		skillRender = _viewSkin.GetSingleProperty("skillRender", 2) as GameObject;
		skillLevel = _viewSkin.GetSingleProperty("skillLevel", 3) as UIText;
		skillName = _viewSkin.GetSingleProperty("skillName", 4) as UIText;
		skillDes = _viewSkin.GetSingleProperty("skillDes", 5) as UIText;
		skillStarRoot = _viewSkin.GetSingleProperty("skillStarRoot", 6) as GameObject;
		skillStarItem = _viewSkin.GetSingleProperty("skillStarItem", 7) as GameObject;
		skillStarList = _viewSkin.GetSingleProperty("skillStarList", 8) as GameObject;
		skillLevelInfoItem = _viewSkin.GetSingleProperty("skillLevelInfoItem", 9) as GameObject;
		skillLevelInfoRoot = _viewSkin.GetSingleProperty("skillLevelInfoRoot", 10) as GameObject;
		costItemRender = _viewSkin.GetSingleProperty("costItemRender", 11) as GameObject;
		costLabel = _viewSkin.GetSingleProperty("costLabel", 12) as UIText;
		upGradeBtn = _viewSkin.GetSingleProperty("upGradeBtn", 13) as UIButton;
		fullLevelTips = _viewSkin.GetSingleProperty("fullLevelTips", 14) as UIText;
		skillLevelInfoScroll = _viewSkin.GetSingleProperty("skillLevelInfoScroll", 15) as ScrollRect;
		costRoot = _viewSkin.GetSingleProperty("costRoot", 16) as GameObject;
		redPoint = _viewSkin.GetSingleProperty("redPoint", 17) as GameObject;
		skillItem = new CommonSkillRender();
		skillItem.Replace(skillRender);
		costItem = new CommonItemItemRenderer();
		costItem.Replace(costItemRender);
		starLevelDesComponent = new ListComponent(skillLevelInfoRoot, skillLevelInfoRoot, skillLevelInfoScroll, skillLevelInfoItem);
		starLevelDesComponent.itemFactory = new GenericItemRendererFactory<HeroSkillEnhanceUpItemRender>();
	}

	public override void Dispose()
	{
		base.Dispose();
	}
}
