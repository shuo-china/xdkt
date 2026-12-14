using System.Collections.Generic;
using Host;
using Host_Assets.Scripts;
using Host_Spine.Unity;
using Host_TMPro;
using Host_UnityEngine;
using Host_UnityEngine.UI;

public class MainUISkin : BaseScriptView
{
	public GameObject idleRewardGo;

	public RedDotRender messageRedDot;

	public JoyStickHelper joystick;

	public GameObject topResourcePanel;

	public GameObject heroarea;

	public UIButton mapBtn;

	public GameObject player;

	public UIButton bagBtn;

	public GameObject mapGo;

	public GameObject bagGo;

	public UIButton timelineBtn;

	public TextMeshProUGUI timeTxt;

	public Image timeStateImg;

	public Slider curTimeStateSlider;

	public GameObject mapitem1;

	public GameObject mapitem2;

	public GameObject teamGuide;

	public GameObject dragGuide;

	public GameObject moreParent;

	public GameObject cell;

	public GameObject morePanelRect;

	public GameObject morePanelCanvas;

	public UIButton teamBtn;

	public GameObject teamBtnGroup;

	public Button gMButton;

	public SkeletonGraphic spinePlayerLvUp;

	public TextMeshProUGUI playerLvTxt;

	public GameObject chatSubGo;

	public TextMeshProUGUI power;

	public GameObject allianceArea;

	public GameObject fastJoinAllianceArea;

	public GameObject fastJoinAssemblyArea;

	public GameObject worldArea;

	public UIButton worldBtn;

	public GameObject cityArea;

	public UIButton cityBtn;

	public GameObject exitArea;

	public UIButton exitBtn;

	public GameObject MailArea;

	public UIButton MailBtn;

	public UIButton buildModeToggle;

	public TextMeshProUGUI cutDown;

	public GameObject joyShow;

	public GameObject bgOn;

	public GameObject dragOn;

	public GameObject joyOn;

	public TextMeshProUGUI villagerNum;

	public GameObject homeFuncGo;

	public SkeletonGraphic adventureSuccess;

	public GameObject mailRedPoint;

	public TextMeshProUGUI mailRedPointNum;

	public GameObject functionBotL;

	public GameObject functionActivity;

	public GameObject villageIconLock;

	public GameObject villageText;

	public TextMeshProUGUI villageCD;

	public UIText name;

	public UIText finishParam;

	public GameObject finishState;

	public GameObject bot;

	public GameObject dungeonMainUI;

	public GameObject energyArea;

	public GameObject diamondArea;

	public Image success_icon;

	public GameObject cutDownBg;

	public UIText exitCutDown;

	public GameObject bagRedDot;

	public UIButton villageInfoBtn;

	public GameObject top;

	public GameObject buildArea;

	public UIButton buildBtn;

	public GameObject buildRedPointObj;

	public GameObject edgeArea;

	public GameObject timelineRect;

	public GameObject mailTips;

	public TextMeshProUGUI mailTipTitle;

	public TextMeshProUGUI mailTipDesc;

	public Button gmFeatureBtn;

	public Button vipBtn;

	public TextMeshProUGUI vipLevel;

	public UIButton shopBtn;

	public GameObject vipRedDot;

	public GameObject queues;

	public GameObject march2;

	public GameObject mid;

	public GameObject bountyRally;

	public GameObject bountyInviteArea;

	public GameObject followerGo;

	public GameObject mapRed;

	public Animator mainUIAniCtrl;

	public GameObject fightArea;

	public GameObject fightEffectArea;

	public GameObject taskChapterArea;

	public GameObject quickIconSkinObj;

	public GameObject bubbleView;

	public UIButton btnMod;

	public GameObject entraShopRed;

	public GameObject serverTimeView;

	public GameObject imgBtnModRed;

	public GameObject buildingListEnterGo;

	public GameObject shopArea;

	public GameObject goldBrickArea;

	public GameObject playerInfo;

	public GameObject teamSLG;

	public GameObject assemblyArea;

	public UIButton assemblyBtn;

	public GameObject btnTavernGo;

	public UIButton btnTavern;

	public TextMeshProUGUI buildQueuesInfoTxt;

	public GameObject worldUnlockGo;

	public RectTransform activityRect;

	public RectTransform funcRRect;

	public GameObject allianceRecommendInfoSubUI;

	public GameObject goWater;

	public RectTransform vietnam18PlusRoot;

	public GameObject sandStormRenderAnchor;

	public LayoutElement gvgPlaceholder;

	public RectTransform buffAnchor;

	public UIButton loserProtectBtn;

	public Image joystickThumb;

	public UIButton detailBtn;

	public GameObject dungeonRewardGo;

	public GridLayoutGroup dungeonRewardLayout;

	public GameObject dungeonArtifact;

	public GameObject allCompeleteGo;

	public GameObject allCompeleteAnimGo;

	public Image influenceImg;

	public UGUIButtonEx homepageBtn;

	public GameObject homepageRed;

	public GameObject seasonTopResourcePanel;

	public UGUIButtonEx likeTipsBtn;

	public GameObject topGuildCalendarRoot;

	public GameObject warWarningGo;

	public GameObject topPubgMatchingRoot;

	public GameObject vipLevelNewRedPoint;

	public GameObject quickhomeBtnGo;

	public GameObject quickhomeParent;

	public GameObject leftForeShow;

	public Button botRArrowBtn;

	public RectTransform botRArrowImg;

	public RectTransform botRMask;

	public Canvas vipLevelNewCanvas;

	public Button showGMBtn;

	public GameObject areaTipsRoot;

	public GameObject topFortLeagueBattleRoot;

	public GameObject goKvkEnv;

	public SkinUObjectList<RectTransform> bubbleTrans;

	public SkinUObjectList<GameObject> energyGos;

	public SkinUObjectList<RectTransform> taskAnchorArr;

	public SkinUObjectList<GameObject> idleRewardGoArr;

	public RectTransform joystickThumbRectTransform;

	public RectTransform joystickArrow;

	public TopResourceInfoComponent topResourceInfoComponent;

	public SeasonTopResourceInfoComponent seasonTopResourceInfoComponent;

	public ListComponentV2 dungeonRewardList;

	public List<ResourceAreaSkin> itemList;

	public List<GameObject> gameobjItemList;

	public Animator exitAnim;

	public RedDotRender redDotRender;

	private MainUIServerTimeSkin _serverTimeView;

	public CommonItemRenderer buffRender;

	private int _playEnterExitAnimTimer;

	public static GameObject mailArea { get; private set; }

	public MainUISkin(GameObject viewObj)
		: base(viewObj)
	{
		joystick = _viewSkin.GetSingleProperty("joystick", 0) as JoyStickHelper;
		topResourcePanel = _viewSkin.GetSingleProperty("topResourcePanel", 1) as GameObject;
		heroarea = _viewSkin.GetSingleProperty("heroarea", 2) as GameObject;
		mapBtn = _viewSkin.GetSingleProperty("mapBtn", 3) as UIButton;
		player = _viewSkin.GetSingleProperty("player", 4) as GameObject;
		bagBtn = _viewSkin.GetSingleProperty("bagBtn", 5) as UIButton;
		mapGo = _viewSkin.GetSingleProperty("mapGo", 6) as GameObject;
		bagGo = _viewSkin.GetSingleProperty("bagGo", 7) as GameObject;
		timelineBtn = _viewSkin.GetSingleProperty("timelineBtn", 8) as UIButton;
		timeTxt = _viewSkin.GetSingleProperty("timeTxt", 9) as TextMeshProUGUI;
		timeStateImg = _viewSkin.GetSingleProperty("timeStateImg", 10) as Image;
		curTimeStateSlider = _viewSkin.GetSingleProperty("curTimeStateSlider", 11) as Slider;
		mapitem1 = _viewSkin.GetSingleProperty("mapitem1", 12) as GameObject;
		mapitem2 = _viewSkin.GetSingleProperty("mapitem2", 13) as GameObject;
		teamGuide = _viewSkin.GetSingleProperty("teamGuide", 14) as GameObject;
		dragGuide = _viewSkin.GetSingleProperty("dragGuide", 15) as GameObject;
		moreParent = _viewSkin.GetSingleProperty("moreParent", 16) as GameObject;
		cell = _viewSkin.GetSingleProperty("cell", 17) as GameObject;
		morePanelRect = _viewSkin.GetSingleProperty("morePanelRect", 18) as GameObject;
		morePanelCanvas = _viewSkin.GetSingleProperty("morePanelCanvas", 19) as GameObject;
		teamBtn = _viewSkin.GetSingleProperty("teamBtn", 20) as UIButton;
		teamBtnGroup = _viewSkin.GetSingleProperty("teamBtnGroup", 21) as GameObject;
		gMButton = _viewSkin.GetSingleProperty("gMButton", 22) as Button;
		spinePlayerLvUp = _viewSkin.GetSingleProperty("spinePlayerLvUp", 23) as SkeletonGraphic;
		playerLvTxt = _viewSkin.GetSingleProperty("playerLvTxt", 24) as TextMeshProUGUI;
		chatSubGo = _viewSkin.GetSingleProperty("chatSubGo", 25) as GameObject;
		power = _viewSkin.GetSingleProperty("power", 26) as TextMeshProUGUI;
		allianceArea = _viewSkin.GetSingleProperty("allianceArea", 27) as GameObject;
		fastJoinAllianceArea = _viewSkin.GetSingleProperty("fastJoinAllianceArea", 28) as GameObject;
		fastJoinAssemblyArea = _viewSkin.GetSingleProperty("fastJoinAssemblyArea", 29) as GameObject;
		worldArea = _viewSkin.GetSingleProperty("worldArea", 30) as GameObject;
		worldBtn = _viewSkin.GetSingleProperty("worldBtn", 31) as UIButton;
		cityArea = _viewSkin.GetSingleProperty("cityArea", 32) as GameObject;
		cityBtn = _viewSkin.GetSingleProperty("cityBtn", 33) as UIButton;
		exitArea = _viewSkin.GetSingleProperty("exitArea", 34) as GameObject;
		exitBtn = _viewSkin.GetSingleProperty("exitBtn", 35) as UIButton;
		MailArea = _viewSkin.GetSingleProperty("MailArea", 36) as GameObject;
		MailBtn = _viewSkin.GetSingleProperty("MailBtn", 37) as UIButton;
		buildModeToggle = _viewSkin.GetSingleProperty("buildModeToggle", 38) as UIButton;
		cutDown = _viewSkin.GetSingleProperty("cutDown", 39) as TextMeshProUGUI;
		joyShow = _viewSkin.GetSingleProperty("joyShow", 40) as GameObject;
		bgOn = _viewSkin.GetSingleProperty("bgOn", 41) as GameObject;
		dragOn = _viewSkin.GetSingleProperty("dragOn", 42) as GameObject;
		joyOn = _viewSkin.GetSingleProperty("joyOn", 43) as GameObject;
		villagerNum = _viewSkin.GetSingleProperty("villagerNum", 44) as TextMeshProUGUI;
		homeFuncGo = _viewSkin.GetSingleProperty("homeFuncGo", 45) as GameObject;
		adventureSuccess = _viewSkin.GetSingleProperty("adventureSuccess", 46) as SkeletonGraphic;
		mailRedPoint = _viewSkin.GetSingleProperty("mailRedPoint", 47) as GameObject;
		mailRedPointNum = _viewSkin.GetSingleProperty("mailRedPointNum", 48) as TextMeshProUGUI;
		functionBotL = _viewSkin.GetSingleProperty("functionBotL", 49) as GameObject;
		functionActivity = _viewSkin.GetSingleProperty("functionActivity", 50) as GameObject;
		villageIconLock = _viewSkin.GetSingleProperty("villageIconLock", 51) as GameObject;
		villageText = _viewSkin.GetSingleProperty("villageText", 52) as GameObject;
		villageCD = _viewSkin.GetSingleProperty("villageCD", 53) as TextMeshProUGUI;
		name = _viewSkin.GetSingleProperty("name", 54) as UIText;
		finishParam = _viewSkin.GetSingleProperty("finishParam", 55) as UIText;
		finishState = _viewSkin.GetSingleProperty("finishState", 56) as GameObject;
		bot = _viewSkin.GetSingleProperty("bot", 57) as GameObject;
		dungeonMainUI = _viewSkin.GetSingleProperty("dungeonMainUI", 58) as GameObject;
		energyArea = _viewSkin.GetSingleProperty("energyArea", 59) as GameObject;
		diamondArea = _viewSkin.GetSingleProperty("diamondArea", 60) as GameObject;
		success_icon = _viewSkin.GetSingleProperty("success_icon", 61) as Image;
		cutDownBg = _viewSkin.GetSingleProperty("cutDownBg", 62) as GameObject;
		exitCutDown = _viewSkin.GetSingleProperty("exitCutDown", 63) as UIText;
		bagRedDot = _viewSkin.GetSingleProperty("bagRedDot", 64) as GameObject;
		villageInfoBtn = _viewSkin.GetSingleProperty("villageInfoBtn", 65) as UIButton;
		top = _viewSkin.GetSingleProperty("top", 66) as GameObject;
		buildArea = _viewSkin.GetSingleProperty("buildArea", 67) as GameObject;
		buildBtn = _viewSkin.GetSingleProperty("buildBtn", 68) as UIButton;
		buildRedPointObj = _viewSkin.GetSingleProperty("buildRedPointObj", 69) as GameObject;
		edgeArea = _viewSkin.GetSingleProperty("edgeArea", 70) as GameObject;
		timelineRect = _viewSkin.GetSingleProperty("timelineRect", 71) as GameObject;
		mailTips = _viewSkin.GetSingleProperty("mailTips", 72) as GameObject;
		mailTipTitle = _viewSkin.GetSingleProperty("mailTipTitle", 73) as TextMeshProUGUI;
		mailTipDesc = _viewSkin.GetSingleProperty("mailTipDesc", 74) as TextMeshProUGUI;
		gmFeatureBtn = _viewSkin.GetSingleProperty("gmFeatureBtn", 75) as Button;
		vipBtn = _viewSkin.GetSingleProperty("vipBtn", 76) as Button;
		vipLevel = _viewSkin.GetSingleProperty("vipLevel", 77) as TextMeshProUGUI;
		shopBtn = _viewSkin.GetSingleProperty("shopBtn", 78) as UIButton;
		vipRedDot = _viewSkin.GetSingleProperty("vipRedDot", 79) as GameObject;
		queues = _viewSkin.GetSingleProperty("queues", 80) as GameObject;
		march2 = _viewSkin.GetSingleProperty("march2", 81) as GameObject;
		mid = _viewSkin.GetSingleProperty("mid", 82) as GameObject;
		bountyRally = _viewSkin.GetSingleProperty("bountyRally", 83) as GameObject;
		bountyInviteArea = _viewSkin.GetSingleProperty("bountyInviteArea", 84) as GameObject;
		followerGo = _viewSkin.GetSingleProperty("followerGo", 85) as GameObject;
		mapRed = _viewSkin.GetSingleProperty("mapRed", 86) as GameObject;
		mainUIAniCtrl = _viewSkin.GetSingleProperty("mainUIAniCtrl", 87) as Animator;
		fightArea = _viewSkin.GetSingleProperty("fightArea", 88) as GameObject;
		fightEffectArea = _viewSkin.GetSingleProperty("fightEffectArea", 89) as GameObject;
		taskChapterArea = _viewSkin.GetSingleProperty("taskChapterArea", 90) as GameObject;
		quickIconSkinObj = _viewSkin.GetSingleProperty("quickIconSkinObj", 91) as GameObject;
		bubbleView = _viewSkin.GetSingleProperty("bubbleView", 92) as GameObject;
		btnMod = _viewSkin.GetSingleProperty("btnMod", 93) as UIButton;
		entraShopRed = _viewSkin.GetSingleProperty("entraShopRed", 94) as GameObject;
		serverTimeView = _viewSkin.GetSingleProperty("serverTimeView", 95) as GameObject;
		imgBtnModRed = _viewSkin.GetSingleProperty("imgBtnModRed", 96) as GameObject;
		buildingListEnterGo = _viewSkin.GetSingleProperty("buildingListEnterGo", 97) as GameObject;
		shopArea = _viewSkin.GetSingleProperty("shopArea", 98) as GameObject;
		goldBrickArea = _viewSkin.GetSingleProperty("goldBrickArea", 99) as GameObject;
		playerInfo = _viewSkin.GetSingleProperty("playerInfo", 100) as GameObject;
		teamSLG = _viewSkin.GetSingleProperty("teamSLG", 101) as GameObject;
		assemblyArea = _viewSkin.GetSingleProperty("assemblyArea", 102) as GameObject;
		assemblyBtn = _viewSkin.GetSingleProperty("assemblyBtn", 103) as UIButton;
		btnTavernGo = _viewSkin.GetSingleProperty("btnTavernGo", 104) as GameObject;
		btnTavern = _viewSkin.GetSingleProperty("btnTavern", 105) as UIButton;
		buildQueuesInfoTxt = _viewSkin.GetSingleProperty("buildQueuesInfoTxt", 106) as TextMeshProUGUI;
		worldUnlockGo = _viewSkin.GetSingleProperty("worldUnlockGo", 107) as GameObject;
		activityRect = _viewSkin.GetSingleProperty("activityRect", 108) as RectTransform;
		funcRRect = _viewSkin.GetSingleProperty("funcRRect", 109) as RectTransform;
		allianceRecommendInfoSubUI = _viewSkin.GetSingleProperty("allianceRecommendInfoSubUI", 110) as GameObject;
		goWater = _viewSkin.GetSingleProperty("goWater", 111) as GameObject;
		vietnam18PlusRoot = _viewSkin.GetSingleProperty("vietnam18PlusRoot", 112) as RectTransform;
		sandStormRenderAnchor = _viewSkin.GetSingleProperty("sandStormRenderAnchor", 113) as GameObject;
		gvgPlaceholder = _viewSkin.GetSingleProperty("gvgPlaceholder", 114) as LayoutElement;
		buffAnchor = _viewSkin.GetSingleProperty("buffAnchor", 116) as RectTransform;
		loserProtectBtn = _viewSkin.GetSingleProperty("loserProtectBtn", 117) as UIButton;
		joystickThumb = _viewSkin.GetSingleProperty("joystickThumb", 118) as Image;
		detailBtn = _viewSkin.GetSingleProperty("detailBtn", 119) as UIButton;
		dungeonRewardGo = _viewSkin.GetSingleProperty("dungeonRewardGo", 120) as GameObject;
		dungeonRewardLayout = _viewSkin.GetSingleProperty("dungeonRewardLayout", 121) as GridLayoutGroup;
		dungeonArtifact = _viewSkin.GetSingleProperty("dungeonArtifact", 122) as GameObject;
		allCompeleteGo = _viewSkin.GetSingleProperty("allCompeleteGo", 123) as GameObject;
		allCompeleteAnimGo = _viewSkin.GetSingleProperty("allCompeleteAnimGo", 124) as GameObject;
		influenceImg = _viewSkin.GetSingleProperty("influenceImg", 125) as Image;
		homepageBtn = _viewSkin.GetSingleProperty("homepageBtn", 126) as UGUIButtonEx;
		homepageRed = _viewSkin.GetSingleProperty("homepageRed", 127) as GameObject;
		seasonTopResourcePanel = _viewSkin.GetSingleProperty("seasonTopResourcePanel", 128) as GameObject;
		likeTipsBtn = _viewSkin.GetSingleProperty("likeTipsBtn", 129) as UGUIButtonEx;
		topGuildCalendarRoot = _viewSkin.GetSingleProperty("topGuildCalendarRoot", 130) as GameObject;
		warWarningGo = _viewSkin.GetSingleProperty("warWarningGo", 131) as GameObject;
		topPubgMatchingRoot = _viewSkin.GetSingleProperty("topPubgMatchingRoot", 132) as GameObject;
		vipLevelNewRedPoint = _viewSkin.GetSingleProperty("vipLevelNewRedPoint", 133) as GameObject;
		quickhomeBtnGo = _viewSkin.GetSingleProperty("quickhomeBtnGo", 134) as GameObject;
		quickhomeParent = _viewSkin.GetSingleProperty("quickhomeParent", 135) as GameObject;
		leftForeShow = _viewSkin.GetSingleProperty("leftForeShow", 136) as GameObject;
		botRArrowBtn = _viewSkin.GetSingleProperty("botRArrowBtn", 137) as Button;
		botRArrowImg = _viewSkin.GetSingleProperty("botRArrowImg", 138) as RectTransform;
		botRMask = _viewSkin.GetSingleProperty("botRMask", 139) as RectTransform;
		vipLevelNewCanvas = _viewSkin.GetSingleProperty("vipLevelNewCanvas", 140) as Canvas;
		showGMBtn = _viewSkin.GetSingleProperty("showGMBtn", 141) as Button;
		areaTipsRoot = _viewSkin.GetSingleProperty("areaTipsRoot", 142) as GameObject;
		topFortLeagueBattleRoot = _viewSkin.GetSingleProperty("topFortLeagueBattleRoot", 143) as GameObject;
		goKvkEnv = _viewSkin.GetSingleProperty("goKvkEnv", 144) as GameObject;
		bubbleTrans = new SkinUObjectList<RectTransform>(_viewSkin, "bubbleTrans", 0);
		energyGos = new SkinUObjectList<GameObject>(_viewSkin, "energyGos", 1);
		taskAnchorArr = new SkinUObjectList<RectTransform>(_viewSkin, "taskAnchorArr", 2);
		idleRewardGoArr = new SkinUObjectList<GameObject>(_viewSkin, "idleRewardGoArr", 3);
		Transform transform = joystick.transform.Find("arrow");
		if (transform != null)
		{
			joystickArrow = transform.GetComponent<RectTransform>();
			if (joystickArrow != null)
			{
				joystickArrow.transform.SetParent(joystick.transform.parent);
			}
		}
		if (joystickThumb != null)
		{
			joystickThumbRectTransform = joystickThumb.GetComponent<RectTransform>();
		}
		if (messageRedDot == null)
		{
			messageRedDot = new RedDotRender();
			messageRedDot.Replace(homepageRed);
		}
		PowerUtils.SetInfluenceIconByServer(influenceImg);
		mailArea = _viewSkin.GetSingleProperty("mailAnim", 129) as GameObject;
		topResourceInfoComponent = new TopResourceInfoComponent(topResourcePanel, spyResourceChange: true, needAddCanvas: false, canOpenShop: false);
		seasonTopResourceInfoComponent = new SeasonTopResourceInfoComponent(seasonTopResourcePanel);
		TBaseProxy<PushNoticeProxy>.instance.CheckEnergyPush();
		itemList = new List<ResourceAreaSkin>();
		ResourceAreaSkin item = new ResourceAreaSkin(mapitem1);
		itemList.Add(item);
		ResourceAreaSkin item2 = new ResourceAreaSkin(mapitem2);
		itemList.Add(item2);
		gameobjItemList = new List<GameObject> { mapitem1, mapitem2 };
		exitAnim = exitArea.GetComponent<Animator>();
		redDotRender = new RedDotRender();
		redDotRender.Replace(vipRedDot);
		redDotRender.data = new RedDotRender.ViewVo("mainUiVip", CommonRedDotRender.RedType.Small);
		_serverTimeView = new MainUIServerTimeSkin(serverTimeView);
		buffRender = new CommonItemRenderer(buffAnchor);
		dungeonRewardList = new ListComponentV2(dungeonRewardLayout.gameObject, dungeonRewardLayout.gameObject);
		dungeonRewardList.default_scale = 0.6f;
		if (PlatformUtils.UsePCStyleWideScreenUI())
		{
			Transform transform2 = top.transform.Find("Image (3)");
			if (transform2 != null)
			{
				transform2.gameObject.SetActive(value: false);
			}
		}
		int num = 0;
		for (int i = 0; i < idleRewardGoArr.length; i++)
		{
			if (i == num)
			{
				idleRewardGoArr[i].SetActive(value: true);
				idleRewardGo = idleRewardGoArr[i];
			}
			else
			{
				idleRewardGoArr[i].SetActive(value: false);
			}
		}
		if (idleRewardGo == null)
		{
			idleRewardGo = idleRewardGoArr[0];
		}
		RegisterAutoDisposeObject(dungeonRewardList);
	}

	public void ShowRollAnim()
	{
		mainUIAniCtrl.Play("MainUI_top");
	}

	public void SetMainUIExpandState(bool isExpandState)
	{
		string trigger = (isExpandState ? "isExpand" : "isShrink");
		mainUIAniCtrl.SetTrigger(trigger);
	}

	public void ShowMainUIExpandDirectly()
	{
		if (!mainUIAniCtrl.GetBool("Show"))
		{
			mainUIAniCtrl.SetBool("Show", value: true);
			mainUIAniCtrl.SetTrigger("Open");
		}
		else
		{
			mainUIAniCtrl.SetTrigger("directExpand");
		}
	}

	public void HideMainUIDirectly()
	{
		mainUIAniCtrl.SetTrigger("directClose");
		mainUIAniCtrl.SetBool("Show", value: false);
	}

	public override void Dispose()
	{
		messageRedDot?.Dispose();
		messageRedDot = null;
		redDotRender?.Dispose();
		topResourceInfoComponent.Dispose();
		topResourceInfoComponent = null;
		seasonTopResourceInfoComponent.Dispose();
		seasonTopResourceInfoComponent = null;
		_serverTimeView.Dispose();
		buffRender?.Dispose();
		buffRender = null;
		GlobalScheduler.RemoveLimitUpdator(ref _playEnterExitAnimTimer);
		base.Dispose();
	}

	public void PlayHideAnim(bool isHide)
	{
		if (isHide)
		{
			mainUIAniCtrl.SetBool("Show", value: false);
			mainUIAniCtrl.SetTrigger("Exit");
		}
		else
		{
			mainUIAniCtrl.SetBool("Show", value: true);
			mainUIAniCtrl.SetTrigger("Open");
		}
		GlobalScheduler.RemoveLimitUpdator(ref _playEnterExitAnimTimer);
		_playEnterExitAnimTimer = GlobalScheduler.CallOnce(0.42f, (int i, object o, UpdateTimeInfo arg3) =>
		{
		});
	}
}
