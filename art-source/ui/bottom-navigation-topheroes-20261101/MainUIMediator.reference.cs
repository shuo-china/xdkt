using System;
using System.Collections.Generic;
using System.Linq;
using FM_Mono;
using FibMatrix;
using FightModule;
using HomeMap;
using Host;
using Host_Assets.Scripts;
using Host_DG.Tweening;
using Host_FibMatrix;
using Host_TMPro;
using Host_UnityEngine;
using Host_UnityEngine.UI;
using RiverBISDK;
using topHero.Protocol;
using topHero.Protocol.Constant;
using topHero.Protocol.Structure;

public class MainUIMediator : AbstractUIMediator
{
	public enum MainUIType
	{
		Normal,
		WorldMain
	}

	[Flags]
	public enum EBagBtnStateChangeReason : byte
	{
		Active = 0,
		SetElementsActive = 1,
		RefreshUiVisibility = 2,
		InOtherBigMap = 4,
		NotOpen = 8,
		RefreshUiVAndInOtherBigMap = RefreshUiVisibility | InOtherBigMap,
		CheckTimer = RefreshUiVAndInOtherBigMap | SetElementsActive
	}

	private BuildingListBtnRender _buildingListBtnRender;

	private WarWarningRender _warWarningRender;

	private MainUISkin _view;

	private TaskMediator _taskMediator;

	public bool isShowJoy;

	public MainUIShopAreaSkin teamBtnSkin;

	public int villageUpdater;

	public bool canBuildTeleDoor;

	public bool isPlayingAdventureSuccess;

	public int _adventureSuccessUpdater;

	public int _mailUpdater;

	public bool isFirstEnterSafeArena = true;

	private GameObject effectBgObj;

	private IAsyncResourceRequest _effectBgRequest;

	private int dealyResourceRollAnim;

	private bool _needShowJoyStick;

	private bool _isSceneLoading;

	private Action<long> _vipLevelNewRedDotCallback;

	private bool _isBotRCollapsed;

	private bool _botRAnimIsExpanding;

	private Tween _botRTween;

	private RectTransform _botRArrowRect;

	private List<GameObject> _botRHideObjects;

	private HashSet<GameObject> _botRContentObjects;

	private HostArray<Vector3> _botRCorners;

	private VerticalLayoutGroup _botRLayoutGroup;

	private float _botRSpacing;

	private float _botRPaddingBottom;

	private Dictionary<GameObject, CanvasGroup> _botRCanvasGroups;

	private Dictionary<GameObject, RectTransform> _botRRectCache;

	private Dictionary<RectTransform, float> _botRKeepOriginalY;

	private List<GameObject> _botRKeepObjects;

	private List<GameObject> _botRAllObjects;

	private float _botRArrowExpandedY;

	private RectTransform _bountyInviteRect;

	private bool _bountyInviteVisible;

	private const float BOTR_ARROW_OFFSET = 81f;

	private const float BOTR_ANIM_DURATION = 0.3f;

	private IAsyncResourceRequest _viewRequest;

	private int startAdventureTime;

	private bool isStartAdventure;

	private bool isEndAdventure;

	private int exitTime;

	private MainUIType _currType;

	private FightEffectSubLogic effectSubLogic;

	private FightSubLogic fightSubLogic;

	private FightSubLogic dungeonArtifact;

	private MainUIBuffIconAreaVo _buffAreaData;

	private int _schedulerBatchId;

	private int _refreshBatchCount;

	private bool needSW;

	private IAsyncResourceRequest _vnReq;

	private IAsyncResourceRequest queuePrefabRequest;

	private int _sendPosMsg;

	private int _sendPosTimer;

	private List<string> _registeredSubMediators = new List<string>();

	private int _levelUpUpdator;

	private int _cityTimer;

	private int _timerDriverID = -1;

	private RectTransform gvgTeamSlgAnchor;

	private bool isCrossViewing => TBaseProxy<CrossServerViewProxy>.instance?.IsCrossViewing() ?? false;

	public override bool isActive
	{
		get
		{
			if (_view != null && _view.gameObject != null)
			{
				return _view.gameObject.activeSelf;
			}
			return false;
		}
	}

	public MainUIMediator()
		: base("MainUI")
	{
		RegisterNotificationHandler("NeedShowSocialPopularPanel", OnShowSocialPopularPanel, ignoreWhenInActive: true);
		RegisterNotificationHandler("show_main_ui", OnShowMainUI);
		RegisterNotificationHandler("hide_main_ui", OnHideMainUI);
		RegisterNotificationHandler("play_hide_main_ui_anim", OnPlayHideMainUIAnim);
		RegisterNotificationHandler("show_joystick", ShowJoy, ignoreWhenInActive: true);
		RegisterNotificationHandler("hide_joystick", HideJoy, ignoreWhenInActive: true);
		RegisterNotificationHandler("funtion_refresh", RefreshFunction, ignoreWhenInActive: true);
		RegisterNotificationHandler("UpdateOpenFunctions", RefreshActivity, ignoreWhenInActive: true);
		RegisterNotificationHandler("update_player_info", OnPlayerLevelUp, ignoreWhenInActive: true);
		RegisterNotificationHandler("ON_ROLE_LEVEL_CHANGED", OnRoleLevelChangedForVnWebConfirm, ignoreWhenInActive: true);
		RegisterNotificationHandler("show_exclusive_item", ShowCurSceneItem, ignoreWhenInActive: true);
		RegisterNotificationHandler("update_player_bag", UpdateItemCount, ignoreWhenInActive: true);
		RegisterNotificationHandler("update_mail_unread_data", UpdateMailRedPoint, ignoreWhenInActive: true);
		RegisterNotificationHandler("get_new_mail", ShowNewMailTips, ignoreWhenInActive: true);
		RegisterNotificationHandler("OnUpdateExchangeInfo", ExchangeUpdate, ignoreWhenInActive: true);
		RegisterNotificationHandler("OnGetExchangeInfo", RefreshShopRed, ignoreWhenInActive: true);
		RegisterNotificationHandler("player_enter_safe_area", EnterSafeAreaHandler, ignoreWhenInActive: true);
		RegisterNotificationHandler("player_leave_safe_area", LeaveSafeAreaHandler, ignoreWhenInActive: true);
		RegisterNotificationHandler("ui_enter_safe_area", UIEnterSafeAreaHandler, ignoreWhenInActive: true);
		RegisterNotificationHandler("ui_leave_safe_area", UILeaveSafeAreaHandler, ignoreWhenInActive: true);
		RegisterNotificationHandler("on_get_player_pos", OnPlayerWorldPosChanged, ignoreWhenInActive: true);
		RegisterNotificationHandler("power_change", UpdatePower, ignoreWhenInActive: true);
		RegisterNotificationHandler("adventure_event", StartAdventure, ignoreWhenInActive: true);
		RegisterNotificationHandler("show_adventure_success", ShowAdventureSuccess, ignoreWhenInActive: true);
		RegisterNotificationHandler("jump_to_world_map", JumpToWorld, ignoreWhenInActive: true);
		RegisterNotificationHandler("get_build_diy", SetBagRedDot);
		RegisterNotificationHandler("start_arena", StartTower, ignoreWhenInActive: true);
		RegisterNotificationHandler("update_team_red_point", UpdateTeamRedPoint, ignoreWhenInActive: true);
		RegisterNotificationHandler("build_data_update", RefreshBuildData, ignoreWhenInActive: true);
		RegisterNotificationHandler("main_castle_level_up_main", OnMainBuildingUpgrade, ignoreWhenInActive: true);
		RegisterNotificationHandler("update_player_resource", RefreshPlayerResource, ignoreWhenInActive: true);
		RegisterNotificationHandler("finish_village_expand", RefreshVillageExpand, ignoreWhenInActive: true);
		RegisterNotificationHandler("update_bag_red_point", SetBagRedDot, ignoreWhenInActive: true);
		RegisterNotificationHandler("home_map_inhome", RefreshTeamBtnGroup, ignoreWhenInActive: true);
		RegisterNotificationHandler("on_get_player_info", UpdateVipData, ignoreWhenInActive: true);
		RegisterNotificationHandler("on_update_player_info", UpdateVipData, ignoreWhenInActive: true);
		RegisterNotificationHandler("update_vip_daily_free", UpdateVipData, ignoreWhenInActive: true);
		RegisterNotificationHandler("update_vip_0_exchange", UpdateVipData, ignoreWhenInActive: true);
		RegisterNotificationHandler("update_map_completion", RefreshMapRed, ignoreWhenInActive: true);
		RegisterNotificationHandler("finish_event", RefreshMapRed, ignoreWhenInActive: true);
		RegisterNotificationHandler("EnterScene", SetQueueShow, ignoreWhenInActive: true);
		RegisterNotificationHandler("WorldMapEnterLodState", CheckExpandStateWhenLodChange, ignoreWhenInActive: true);
		RegisterNotificationHandler("WorldMapLeaveLodState", CheckExpandStateWhenLodChange, ignoreWhenInActive: true);
		RegisterNotificationHandler("SetMainUIShowHideState", SetMainUIShowHideState);
		RegisterNotificationHandler("on_hide_ui_layer", OnHideMainUILayer, ignoreWhenInActive: true);
		RegisterNotificationHandler("__after_main_ui_show", OnShowMainUILayer, ignoreWhenInActive: true);
		RegisterNotificationHandler("SelfCityBeDestory", ReceiveSelfCityBeFlyMessgae, ignoreWhenInActive: true);
		RegisterNotificationHandler("loading_panel_finish", OnStartLoadingPanelHide, ignoreWhenInActive: true);
		RegisterNotificationHandler("ShowAdventureTeamPanel", OnShowAdventureTeamPanel, ignoreWhenInActive: true);
		RegisterNotificationHandler("update_mod", UpdateModShow, ignoreWhenInActive: true);
		RegisterNotificationHandler("UpdatePmChatRed", OnUpdateModRed, ignoreWhenInActive: true);
		RegisterNotificationHandler("ChatRoomRedPointChange", OnUpdateModRed, ignoreWhenInActive: true);
		RegisterNotificationHandler("direct_hide_main_ui_anim", OnDirectHideMainUIAnim, ignoreWhenInActive: true);
		RegisterNotificationHandler("build_data_update", UpdateBuildingQueue);
		RegisterNotificationHandler("queues_build_changed", UpdateBuildingQueue);
		RegisterNotificationHandler("LOCALE_FINISH_CALLBACK", LocaleFinishCallback);
		RegisterNotificationHandler("UpdateBountyQuestLv", UpdateUIByBountyLv);
		RegisterNotificationHandler("OnEnterCrossServerView", OnCrossServerViewStateChange);
		RegisterNotificationHandler("OnLevelCrossServerView", OnCrossServerViewStateChange);
		RegisterNotificationHandler("on_get_gvg_setttle_info", OnShowGvgSettlePanel, ignoreWhenInActive: true);
		RegisterNotificationHandler("GlobalBuffUpdate", UpdateBuffInfo, ignoreWhenInActive: true);
		RegisterNotificationHandler("UpdateWorldMiniMap", UpdateBuffInfo, ignoreWhenInActive: true);
		RegisterNotificationHandler("WorldMapTileUpdateDone", UpdateBuffInfo, ignoreWhenInActive: true);
		RegisterNotificationHandler("update_loser_protect", OnLoserProtectReportUpdate);
		RegisterNotificationHandler("remove_loser_protect_report", OnLoserProtectReportUpdate);
		RegisterNotificationHandler("update_loser_protect_sign", OnLoserProtectReportUpdate);
		RegisterNotificationHandler("ServerReconnectComplete", OnServerReconnectComplete);
		RegisterNotificationHandler("ON_GVG_MAIN_SHOW", OnGvgMainUIShow);
		RegisterNotificationHandler("InteractSelfMessageUpdate", OnRefreshInteractReddot, ignoreWhenInActive: true);
		RegisterNotificationHandler("ON_SCENE_LOAD_START", OnSceneLoadStart);
		RegisterNotificationHandler("ON_SCENE_LOAD_FINISH", OnSceneLoadFinish);
		RegisterNotificationHandler("need_show_joystick", OnNeedShowJoystick);
		RegisterNotificationHandler("update_diy_building_data", SetBagRedDot);
		RegisterNotificationHandler("diy_suit_update", SetBagRedDot);
		RegisterNotificationHandler("on_role_gm_permission_changed", OnRoleGMPermissionChanged, ignoreWhenInActive: true);
		RegisterNotificationHandler("UPDATE_FOCUS_MODE", OnFocusModeChanged, ignoreWhenInActive: true);
		RegisterNotificationHandler("FOCUS_MODE_FILTER_CHANGED", OnFocusModeChanged, ignoreWhenInActive: true);
		RegisterNotificationHandler("FAST_JOIN_ASSEMBLY_VISIBILITY_CHANGED", OnAssemblyVisibilityChanged, ignoreWhenInActive: true);
		RegisterNotificationHandler("BOUNTY_INVITE_VISIBILITY_CHANGED", OnBountyInviteVisibilityChanged, ignoreWhenInActive: true);
	}

	private void OnSceneLoadStart(object obj)
	{
		_isSceneLoading = true;
	}

	private void OnSceneLoadFinish(object obj)
	{
		if (_needShowJoyStick)
		{
			_needShowJoyStick = false;
			ShowJoy(null);
		}
		_isSceneLoading = false;
	}

	private void OnNeedShowJoystick(object obj)
	{
		if (_isSceneLoading)
		{
			_needShowJoyStick = true;
			return;
		}
		ShowJoy(null);
		_needShowJoyStick = false;
	}

	private void OnShowSocialPopularPanel(object obj)
	{
		_view.likeTipsBtn.gameObject.SetActive(value: false);
	}

	private void OnServerReconnectComplete(object obj)
	{
		if (!AllianceBossUtils.OpenNewRallyLogic())
		{
			TBaseProxy<AllianceBossProxy>.instance.ClearAutoJoin();
		}
		ApplicationFacade.instance.SendNotification("UPDATE_AUTO_BOSS_SETTING_PANEL_TEAM");
		AgeGateUtils.GetInstance().DoCheckOnReconnected();
	}

	public void LocaleFinishCallback(object obj)
	{
		if (_view != null)
		{
			_view.RefreshLanguage();
		}
	}

	private void OnRefreshInteractReddot(object obj)
	{
		UpdateHomepageRedDot();
	}

	private void OnShowMainUI(object obj)
	{
		_currType = (MainUIType)(obj ?? ((object)MainUIType.Normal));
		if (_view == null)
		{
			if (_viewRequest != null)
			{
				return;
			}
			if (PreloadUtils.MainUIReq == null)
			{
				needSW = false;
				Logger.Warning($"[test login time] xxx:1 {Time.realtimeSinceStartup}, cur frame: {Time.frameCount}");
				_viewRequest = ResourceFacade.instance.LoadPrefabAsync("UI/MainUI/MainUI");
				IAsyncResourceRequest viewRequest = _viewRequest;
				viewRequest.callback = (Action<IAsyncResourceRequest>)Delegate.Combine(viewRequest.callback, new Action<IAsyncResourceRequest>(OnViewLoaded));
			}
			else if (PreloadUtils.MainUIReq.isDone)
			{
				needSW = false;
				Logger.Warning($"[test login time] xxx:2 {Time.realtimeSinceStartup}, cur frame: {Time.frameCount}");
				_viewRequest = PreloadUtils.MainUIReq;
				OnViewLoaded(_viewRequest);
				PreloadUtils.ReleaseMainUIReq();
			}
			else
			{
				needSW = true;
				Logger.Warning($"[test login time] xxx:3 {Time.realtimeSinceStartup}, cur frame: {Time.frameCount}");
				_viewRequest = PreloadUtils.MainUIReq;
				IAsyncResourceRequest viewRequest2 = _viewRequest;
				viewRequest2.callback = (Action<IAsyncResourceRequest>)Delegate.Combine(viewRequest2.callback, new Action<IAsyncResourceRequest>(OnViewLoaded));
				PreloadUtils.ReleaseMainUIReq();
			}
		}
		else
		{
			Refresh();
			TryPlayResourceRollAnim();
		}
		if (_currType == MainUIType.WorldMain)
		{
			TBaseProxy<ServerMoveProxy>.instance.CheckIsOpenFunction();
		}
		SendNotification("update_player_resource");
		ApplicationFacade.instance.SendNotification("on_update_chat_group_quick_icon");
	}

	private void UpdateHomepageRedDot(object data = null)
	{
		if (!TBaseProxy<SwitchProxy>.instance.IsContainSwitchName("social") || GameUtil.IsInWorldMap())
		{
			_view.homepageBtn.gameObject.SetActive(value: false);
			return;
		}
		if (TBaseProxy<PlayerInteractProxy>.instance.GetTotalLastPlayerInteractMessage() > 0 && _currType != MainUIType.WorldMain)
		{
			_view.homepageBtn.gameObject.SetActive(value: true);
		}
		else
		{
			_view.homepageBtn.gameObject.SetActive(value: false);
		}
		RedDotRender.ViewVo data2 = new RedDotRender.ViewVo("mainUiHeadIcon/InteractMessage", showNum: true);
		_view.messageRedDot.data = data2;
	}

	private void OnClickLikeBtn()
	{
		SendNotification("ShowSocialPopularPanel");
		GameUtil.PlayerPrefsSetInt("showSocialPopularPanelLastTime", ClientConfig.serverTime);
		GameUtil.PlayerPrefsSetInt("beLikeTotalCount", PlayerInteractProxy.beLikeTotalCount);
		GameUtil.PlayerPrefsSetInt("beLikeLastTime", (int)((TBaseProxy<PlayerInteractProxy>.instance.selfLikeList.FirstOrDefault()?.time ?? 0) / 1000));
		GameUtil.PlayerPrefsSetInt("showSocialPopularPanelLastTime", ClientConfig.serverTime);
		_view.likeTipsBtn.gameObject.SetActive(value: false);
		TBaseProxy<PlayerInteractProxy>.instance.needShowLikeBtn = false;
	}

	private void OnHomePageBtnClick()
	{
		TBaseProxy<PlayerInteractProxy>.instance.OpenSocialProfilePanel(TBaseProxy<PlayerInfoProxy>.instance.self.roleId);
	}

	private void OnViewLoaded(IAsyncResourceRequest request)
	{
		if (needSW)
		{
			if (TBaseProxy<CommonProxy>.instance.MainUILoadSW != null)
			{
				TBaseProxy<CommonProxy>.instance.MainUILoadSW.Stop();
			}
		}
		else
		{
			TBaseProxy<CommonProxy>.instance.MainUILoadSW = null;
		}
		Logger.Warning($"[test login time] yyy: {Time.realtimeSinceStartup}, cur frame: {Time.frameCount}");
		SceneScheduler._loadingMainUIFinish = true;
		GameObject gameObject = request?.asset as GameObject;
		gameObject.name = "MainUI";
		_view = new MainUISkin(gameObject);
		DoUpdateGM();
		UIManager.AddLayerChild(UIContainer.uiLayer, _view.gameObject);
		_view.gameObject.transform.SetAsFirstSibling();
		RegisterSubMediator(new MainUIMarchRectMediator(new List<GameObject> { _view.march2 }));
		RegisterSubMediator(new WorldMainUIMediator());
		RegisterSubMediator(new GvgMapMainUIMediator());
		RegisterSubMediator(new PubgMapMainUIMediator());
		_taskMediator = new TaskMediator(_view.taskAnchorArr);
		RegisterSubMediator(_taskMediator);
		RegisterSubMediator(new TaskChapterMediator(_view.taskChapterArea));
		RegisterSubMediator(new MainUIHeroSubMediator(_view.heroarea));
		RegisterSubMediator(new MainUIBagSubMediator(_view.bagGo));
		RegisterSubMediator(new MainUIMailSubMediator(_view.MailArea));
		RegisterSubMediator(new MainUIWorldSubMediator(_view.worldArea));
		RegisterSubMediator(new MainUIWorldSubMediator(_view.cityArea));
		RegisterSubMediator(new PlayerInfoSubMediator(_view.player));
		RegisterSubMediator(new MainUIEnvSubMediator(_view.goWater));
		RegisterSubMediator(new MainUIKvkEnvSubMediator(_view.goKvkEnv));
		RegisterSubMediator(new MainUIChatCtrlShowSubMediator(_view.chatSubGo, "MainUI_ChatSubView"));
		RegisterSubMediator(new MainUIFollowerSubMediator(_view.followerGo));
		RegisterSubMediator(new MainUIAllianceSubMediator(_view.allianceArea));
		RegisterSubMediator(new MainUIFastJoinAllianceSubMediator(_view.fastJoinAllianceArea));
		RegisterSubMediator(new MainUITimelineSubMediator(_view.timelineRect));
		RegisterSubMediator(new MainUIEdgeItemMediator(_view.edgeArea));
		RegisterSubMediator(new MainUIFastJoinAssemblySubMediator(_view.fastJoinAssemblyArea));
		RegisterSubMediator(new MainUIFastJoinBountyAssemblySubMediator(_view.bountyRally));
		RegisterSubMediator(new MainUIInvitedBountyAssemblyAreaSubMediator(_view.bountyInviteArea));
		RegisterSubMediator(new QuickIconSubMediator(_view.quickIconSkinObj));
		RegisterSubMediator(new MainUIBubbleSubMediator(_view.bubbleView, _view.bubbleTrans));
		RegisterSubMediator(new MainUIGoldBrickSubMediator(_view.goldBrickArea));
		RegisterSubMediator(new MainUITavernSubMediator(_view.btnTavernGo));
		RegisterSubMediator(new MainUIAllianceRecomendSubSkinMediator(_view.allianceRecommendInfoSubUI));
		RegisterSubMediator(new SeasonStormMainUIMediator(_view.sandStormRenderAnchor));
		RegisterSubMediator(new MainUILeftForeShowSubMediator(_view.leftForeShow));
		RegisterSubMediator(new GuildCalendarMainNoticeMediator(_view.topGuildCalendarRoot));
		RegisterSubMediator(new PubgActivityMatchingNoticeMediator(_view.topPubgMatchingRoot));
		RegisterSubMediator(new MainUIWorldAreaTipsMeditor(_view.areaTipsRoot));
		RegisterSubMediator(new FortLeagueStartBattleTimeNoticeMediator(_view.topFortLeagueBattleRoot));
		if (TBaseProxy<SwitchProxy>.instance.IsContainSwitchName("firepot_idle"))
		{
			RegisterSubMediator(new MainUIAdventureSubMediator(_view.idleRewardGo));
		}
		if (TBaseProxy<SwitchProxy>.instance.IsContainSwitchName("home_func"))
		{
			RegisterSubMediator(new HomeQuickFuncSubMediator(_view.quickhomeParent));
		}
		effectSubLogic = new FightEffectSubLogic(_view.fightEffectArea);
		fightSubLogic = new FightSubLogic(_view.fightArea);
		dungeonArtifact = new FightSubLogic(_view.dungeonArtifact);
		if (ShopUtils.CheckPlatformShowActivity())
		{
			try
			{
				RegisterSubMediator(new MainUIActivitySubMediator(_view.functionActivity, _taskMediator));
			}
			catch (Exception ex)
			{
				Logger.Error(ex.ToString());
			}
		}
		else
		{
			_view.functionActivity.SetActive(value: false);
		}
		RectTransform rectTransform = _view.bountyInviteArea.transform as RectTransform;
		if (rectTransform != null)
		{
			rectTransform.anchoredPosition = new Vector2(410f, rectTransform.anchoredPosition.y);
		}
		Canvas component = UIContainer.uiLayer.GetComponent<Canvas>();
		if (component != null && _view.vipLevelNewCanvas != null)
		{
			_view.vipLevelNewCanvas.sortingOrder = component.sortingOrder + 1;
		}
		_view.likeTipsBtn.onClick.AddListener(OnClickLikeBtn);
		_view.homepageBtn.onClick.AddListener(OnHomePageBtnClick);
		JoyStickHelper joystick = _view.joystick;
		joystick.onJoyStick = (Action<float, float>)Delegate.Combine(joystick.onJoyStick, new Action<float, float>(SetPlayerPos));
		_view.buildBtn.onClick.AddListener(OnBuildClick);
		_view.mapBtn.onClick.AddListener(OnMapBtnClick);
		_view.assemblyBtn.onClick.AddListener(OnAssemblyClick);
		_view.teamBtn.onClick.AddListener(OnTeamClick);
		_view.exitBtn.onClick.AddListener(OnBackHomeBtnClick);
		_view.MailBtn.onClick.AddListener(OnMailBtnClick);
		_view.worldBtn.onClick.AddListener(OnWorldBtnClick);
		GameUtil.AddSubscribeNotificationListener(_view.worldBtn.gameObject);
		GameUtil.AddSubscribeNotificationListener(_view.MailBtn.gameObject);
		_view.cityBtn.onClick.AddListener(OnCityBtnClick);
		_view.buildModeToggle.onClick.AddListener(ChangeBuildMode);
		_view.vipBtn.onClick.AddListener(OnVipBtnClick);
		_view.shopBtn.onClick.AddListener(OnShop);
		_view.btnMod.onClick.AddListener(OnMod);
		_view.loserProtectBtn.onClick.AddListener(OnLoserProtectBtnClick);
		_view.detailBtn.onClick.AddListener(OnPowerDetailClick);
		InitCollapseArrowButtons();
		RefreshCollapseArrowVisible();
		teamBtnSkin = new MainUIShopAreaSkin(_view.teamBtnGroup);
		_view.timelineRect.SetActive(value: false);
		_view.mailRedPoint.SetActive(TBaseProxy<MailProxy>.instance.GetTotalMailUnReadCount() > 0);
		_view.mailRedPointNum.text = ((TBaseProxy<MailProxy>.instance.GetTotalMailUnReadCount() >= 99) ? "···" : TBaseProxy<MailProxy>.instance.GetTotalMailUnReadCount().ToString());
		_view.vipBtn.gameObject.SetActive(TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.VIP) && !ShopUtils.IsReviewState());
		_view.vipLevel.text = Language.GetContent("UI_Common_Tips_036", TBaseProxy<VipProxy>.instance.curLevel.ToString());
		if (_vipLevelNewRedDotCallback == null)
		{
			_vipLevelNewRedDotCallback = OnVipLevelNewRedDotChanged;
			TBaseProxy<RedDotProxy>.instance.AddListener("mainUiVip/season_gift_new", _vipLevelNewRedDotCallback);
		}
		_vipLevelNewRedDotCallback(TBaseProxy<RedDotProxy>.instance.GetValue("mainUiVip/season_gift_new"));
		_view.bountyRally.SetActive(value: false);
		_view.buildModeToggle.gameObject.SetActive(value: false);
		_view.fightArea.SetActive(value: false);
		_view.joyShow.SetActive(value: false);
		_view.quickhomeBtnGo.SetActive(TBaseProxy<SwitchProxy>.instance.IsContainSwitchName("home_func") && GameUtil.IsInHomeMap() && GameUtil.IsInCity());
		_buildingListBtnRender = new BuildingListBtnRender(_view.buildingListEnterGo);
		_warWarningRender = new WarWarningRender(_view.warWarningGo)
		{
			IsInGvg = false
		};
		if (IsNewAdventureUserFirstEnterHome())
		{
			RegisterSubMediator(new NewUserDragJoystickGuide(_view.joystick, _view.joystickThumb));
		}
		RefreshFunction(null);
		UpdateVipData();
		RefreshActivity();
		UpdatePower(null);
		RefreshBuildRedPoint();
		RefreshMapRed();
		RefreshShopRed();
		IAsyncResourceRequest viewRequest = _viewRequest;
		viewRequest.callback = (Action<IAsyncResourceRequest>)Delegate.Remove(viewRequest.callback, new Action<IAsyncResourceRequest>(OnViewLoaded));
		_viewRequest.Dispose();
		_viewRequest = null;
		Refresh(isLoad: true);
		GlobalScheduler.CallOnce(1f, (int index, object obj, UpdateTimeInfo itemInfo) =>
		{
			ApplicationFacade.instance.SendNotification("UpdateScrollNoticeData");
		});
		if (Language.IsArabicAutoMirrorOpen())
		{
			ArabicMirror.MirrorEntry(isApplyAutoMirror: true, isNoLuaControl: true, isInnerMirror: true, isProcessRootAnchorAndPivot: true, gameObject);
		}
		CheckVietnamNode();
		UpdateHomepageRedDot();
		TryPlayResourceRollAnim();
	}

	private void DoUpdateGM(bool isinit = true)
	{
		if (_view == null)
		{
			return;
		}
		bool active = GMView.CheckCanShowGmButton();
		if (_view.showGMBtn != null)
		{
			_view.showGMBtn.gameObject.SetActive(active);
			if (isinit)
			{
				_view.showGMBtn.onClick.AddListener(OnGMBtnClick);
			}
		}
	}

	private void CheckVietnamNode()
	{
		bool flag = false;
		if (_view != null && _view.vietnam18PlusRoot != null && _view.vietnam18PlusRoot.transform != null)
		{
			flag = _view.vietnam18PlusRoot.transform.childCount > 0;
		}
		if ((!PlatformFacade.instance.isVN | flag) || ClientConfig.isReviewVersion || !PlatformFacade.instance.isVN)
		{
			return;
		}
		_vnReq?.Dispose();
		string localPath = "UI/Loading/Vietnam18Plus";
		_vnReq = ResourceFacade.instance.LoadPrefabAsync(localPath);
		_vnReq.callback = (IAsyncResourceRequest request) =>
		{
			if (request.asset is GameObject gameObject)
			{
				RectTransform component = gameObject.GetComponent<RectTransform>();
				component.SetParent(_view.vietnam18PlusRoot);
				component.anchoredPosition = Vector2.zero;
				component.localScale = Vector3.one;
				component.anchorMin = Vector2.zero;
				component.anchorMax = Vector2.one;
				component.offsetMax = Vector2.zero;
				component.offsetMin = Vector2.zero;
			}
			_vnReq?.Dispose();
			_vnReq = null;
		};
	}

	private void Refresh(bool isLoad = false)
	{
		ShowEffectBg();
		UpdateModShow();
		TBaseProxy<HeroProxy>.instance.CheckHeroHasRed();
		CheckToggleState();
		SetCityTime();
		RefreshBuildBtn();
		CheckIsSelfCityBeFly();
		RefreshUiVisibility();
		RefreshCollapseArrowVisible();
		UpdateBuffInfo();
		OnLoserProtectReportUpdate();
		_view.idleRewardGo.SetActive(value: false);
		if (_currType == MainUIType.Normal)
		{
			isShowJoy = true;
			canBuildTeleDoor = true;
			_view.topResourceInfoComponent.SetHomeShow();
			_view.teamSLG.SetActive(value: false);
			_view.joystick.gameObject.SetActive(TBaseProxy<PlayerInfoProxy>.instance.buildMode == 1);
			_view.followerGo.SetActive(value: true);
			_view.worldBtn.gameObject.SetActive(value: true);
			SetHeroAreaShow(flag: true);
			_view.teamBtnGroup.SetActive(value: false);
			_view.btnTavernGo.SetActive(value: false);
			_view.ShowMainUIExpandDirectly();
			ShowCurSceneItem(HomeMapFacade.instance.curIndex);
			GlobalScheduler.RemoveLimitUpdator(ref villageUpdater);
			villageUpdater = GlobalScheduler.AddTimeLimitUpdator(1f, TickVillageCD);
			if (HomeMapFacade.instance.GetCurMapType() == MapType.AdventureMap)
			{
				StartAdventure();
			}
			_view.allianceRecommendInfoSubUI.SetActive(value: true);
			_view.villageInfoBtn.gameObject.SetActive(value: false);
			_view.gvgPlaceholder.gameObject.SetActive(value: false);
			_view.seasonTopResourceInfoComponent.gameObject.SetActive(value: true);
		}
		else
		{
			isShowJoy = false;
			canBuildTeleDoor = false;
			if (WorldMapProxy.IsSelfWorld() || WorldMapProxy.IsKvkMap())
			{
				_view.topResourceInfoComponent.SetWorldShow();
			}
			else if (!TBaseProxy<WorldMapGvgProxy>.instance.isInGvgMap)
			{
				_ = TBaseProxy<PubgProxy>.instance.isInPubgMap;
			}
			_view.villageInfoBtn.gameObject.SetActive(value: false);
			_view.gvgPlaceholder.gameObject.SetActive(TBaseProxy<WorldMapGvgProxy>.instance.isInGvgMap);
			_view.seasonTopResourceInfoComponent.gameObject.SetActive(!TBaseProxy<WorldMapGvgProxy>.instance.isInGvgMap && !TBaseProxy<PubgProxy>.instance.isInPubgMap);
			GlobalScheduler.CallOnceFrame(1, (int i, object o, UpdateTimeInfo info) =>
			{
				UpdateGvgPlaceholder();
			});
			bool active = !TBaseProxy<PubgProxy>.instance.isInPubgMap && (!isCrossViewing || CanShowTeamSLGInCrossView());
			_view.teamSLG.SetActive(active);
			_view.joystick.gameObject.SetActive(value: false);
			_view.followerGo.SetActive(value: false);
			_view.worldBtn.gameObject.SetActive(value: false);
			_view.teamBtnGroup.SetActive(value: false);
			_view.btnTavernGo.SetActive(value: false);
			_view.allianceRecommendInfoSubUI.SetActive(value: false);
			for (int num = 0; num < _view.gameobjItemList.Count; num++)
			{
				_view.gameobjItemList[num].SetActive(value: false);
			}
			TBaseProxy<TaskProxy>.instance.ContinueTaskGuide();
		}
		bool flag = _currType == MainUIType.WorldMain && !WorldMapProxy.IsSelfWorld() && !WorldMapProxy.IsKvkMap();
		_view.topResourcePanel.SetActive(!flag);
		_view.playerInfo.SetActive(!flag);
		bool flag2 = !FocusModeUtil.IsItemShown(FocusModeItemType.MailBagHero) && _isBotRCollapsed;
		_view.assemblyArea.SetActive(flag && !TBaseProxy<PubgProxy>.instance.isInPubgMap && WorldMapProxy.mapType != WorldMapType.legend && !flag2);
		EnforceBotRCollapseState();
		if (flag)
		{
			_view.taskChapterArea.SetActive(value: false);
		}
		else if (!_view.taskChapterArea.activeSelf)
		{
			bool active2 = (GameUtil.IsInCity() || GameUtil.IsInWorldMap()) && TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.RenaissanceTask);
			_view.taskChapterArea.SetActive(active2);
		}
		SendNotification("show_world_main_ui", WorldMapProxy.mapType);
		OnCrossServerViewStateChange(null);
		SendNotification("REFRESH_SUBCHAT_LIST");
		UpdateHomepageRedDot();
		ApplicationFacade.instance.SendNotification("REFRESH_ANNOUNCEMENT_GOGAO_NOTICE");
	}

	private bool CanShowTeamSLGInCrossView()
	{
		TBaseProxy<PokemonCaptureProxy>.instance.IsInActivity();
		return true;
	}

	private void OnHideMainUILayer(object obj)
	{
		if (_view != null && _view.vipLevelNewCanvas != null)
		{
			_view.vipLevelNewCanvas.enabled = false;
		}
	}

	private void OnShowMainUILayer(object obj)
	{
		if (_view != null && _view.vipLevelNewCanvas != null)
		{
			_view.vipLevelNewCanvas.enabled = true;
		}
	}

	private void SetMainUIShowHideState(object obj)
	{
		if (_view == null || obj == null)
		{
			return;
		}
		bool flag = (bool)obj;
		if (!flag || !AllianceNoticeRuinPickFlow.SuppressMainUiShow)
		{
			_view.mainUIAniCtrl.Rebind();
			_view.gameObject.SetActive(flag);
			if (flag && GameUtil.IsInWorldScene() && (TBaseProxy<WorldMapProxy>.instance.status?.viewport?.zoomLevel).GetValueOrDefault() > 0)
			{
				_view.mainUIAniCtrl.Play("MainUIShrinkAni");
			}
		}
	}

	public void UpdatePower(object obj)
	{
		_view.power.text = GameStringUtils.GetLargeNumberShow(TBaseProxy<PowerProxy>.instance.PlayerPower);
	}

	private void UpdateVipData(object obj = null)
	{
		_view.vipLevel.text = Language.GetContent("UI_Common_Tips_036", TBaseProxy<VipProxy>.instance.curLevel.ToString());
	}

	private void OnVipLevelNewRedDotChanged(long value)
	{
		if (_view != null && _view.vipLevelNewRedPoint != null)
		{
			_view.vipLevelNewRedPoint.SetActive(value > 0);
		}
	}

	private void UpdateBuffInfo(object obj = null)
	{
		if (GameUtil.IsInWorldMap())
		{
			if (_buffAreaData == null)
			{
				_buffAreaData = new MainUIBuffIconAreaVo();
			}
			_buffAreaData.UpdateData();
			_view.buffRender.data = _buffAreaData;
		}
	}

	private void TickVillageCD(int arg1, object arg2, UpdateTimeInfo arg3)
	{
		if (GameUtil.IsInWorldMap())
		{
			GlobalScheduler.RemoveLimitUpdator(ref villageUpdater);
			return;
		}
		if (ClientConfig.serverTime - TBaseProxy<HeroProxy>.instance.teleLastTime >= Settings.return_to_village_cd - TBaseProxy<AttrProxy>.instance.GetPropertyByAttrId(AttributeMeta.AttrName.BackVillageTimeReduce))
		{
			if (_view.villageIconLock.activeSelf)
			{
				_view.villageIconLock.SetActive(value: false);
			}
			if (!_view.villageText.activeSelf)
			{
				_view.villageText.SetActive(value: true);
			}
			if (_view.villageCD.gameObject.activeSelf)
			{
				_view.villageCD.gameObject.SetActive(value: false);
			}
			return;
		}
		if (!_view.villageIconLock.activeSelf)
		{
			_view.villageIconLock.SetActive(value: true);
		}
		if (_view.villageText.activeSelf)
		{
			_view.villageText.SetActive(value: false);
		}
		if (!_view.villageCD.gameObject.activeSelf)
		{
			_view.villageCD.gameObject.SetActive(value: true);
		}
		_view.villageCD.text = TimeUtil.ParseMillisecondToString((Settings.return_to_village_cd - TBaseProxy<AttrProxy>.instance.GetPropertyByAttrId(AttributeMeta.AttrName.BackVillageTimeReduce) - ClientConfig.serverTime + TBaseProxy<HeroProxy>.instance.teleLastTime) * 1000);
	}

	private void OnGMFeatureClicked()
	{
		GMFeatureView.CreateAndShow();
	}

	private void OnGMBtnClick()
	{
		GMView.CreateAndShow();
	}

	public bool IsFuncUnlock(FunctionType functionType)
	{
		return TBaseProxy<FunctionProxy>.instance.CheckFunctionOpenWithSwitch((int)functionType);
	}

	private void OnChangeScene()
	{
		if (TBaseProxy<SeasonProxy>.instance.IsSeasonPreparation())
		{
			SeasonThemeUtil.OpenAdvanceNotice();
			return;
		}
		if (_sendPosMsg > 0)
		{
			_sendPosMsg++;
			return;
		}
		if (TBaseProxy<PlayerInfoProxy>.instance.worldMapInfo.Y == int.MinValue || TBaseProxy<PlayerInfoProxy>.instance.worldMapInfo.X == int.MinValue)
		{
			TBaseProxy<PlayerInfoProxy>.instance.OnGetWorldPlayerPos();
			_sendPosMsg++;
			_sendPosTimer = GlobalScheduler.CallOnce(1f, (int a, object b, UpdateTimeInfo c) =>
			{
				_sendPosMsg = 0;
			});
		}
		else
		{
			WorldMapUtils.OpenWorldWithPos(TBaseProxy<PlayerInfoProxy>.instance.worldMapInfo.X, TBaseProxy<PlayerInfoProxy>.instance.worldMapInfo.Y, autoClick: false);
		}
		if (HomeMapFacade.instance.GetMapInstanceType(HomeMapFacade.instance.curInstance) != MapInstanceType.MainMap)
		{
			TBaseProxy<AdventureProxy>.instance.ExitAdventure();
		}
	}

	private void OnPlayerWorldPosChanged(object obj)
	{
		if (_sendPosMsg > 0)
		{
			if (GlobalScheduler.IsValid(_sendPosTimer))
			{
				GlobalScheduler.RemoveLimitUpdator(ref _sendPosTimer);
			}
			_sendPosMsg = 0;
			OnChangeScene();
		}
	}

	public void SetBagRedDot(object obj)
	{
		_view.bagRedDot.gameObject.SetActive(TBaseProxy<BagProxy>.instance.GetBagRedDotShowState() && (TBaseProxy<DiyBuildProxy>.instance.GetRedDotBuild().Count > 0 || TBaseProxy<BagProxy>.instance.ShowBagRedPoint()));
	}

	private void OnRoleGMPermissionChanged(object obj)
	{
	}

	private void RefreshTeamBtnGroup(object data = null)
	{
		bool active = IsShowTeamBtn();
		_view.teamBtnGroup.SetActive(active);
		bool flag = GameUtil.IsOutVillage();
		ApplicationFacade.instance.SendNotification("SetMainUIIdleRewardShow", flag);
		ApplicationFacade.instance.SendNotification("REFRESH_ANNOUNCEMENT_GOGAO_NOTICE");
	}

	private bool IsShowTeamBtn()
	{
		if (MapTeamFacade.instance.isInHome)
		{
			return false;
		}
		if (_currType == MainUIType.WorldMain)
		{
			return false;
		}
		if (WorldMapProxy.mapType != WorldMapType.none)
		{
			return false;
		}
		if (!TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.BuildMode))
		{
			return false;
		}
		if (!IsFuncUnlock(FunctionType.Team))
		{
			return false;
		}
		return true;
	}

	private void RefreshFunction(object obj)
	{
		SetBagRedDot(null);
		FunctionMeta meta = MetaBase<FunctionMeta, FunctionMetaBuilder>.GetMeta(101);
		meta._condition.Refresh();
		bool flag = meta._condition?.completed ?? false;
		_view.mapGo.gameObject.SetActive(flag && GameUtil.IsOutVillage() && GameUtil.IsInHomeMap());
		SetQueueShow();
	}

	private void OnEnterScene(object obj = null)
	{
		SetQueueShow();
		UpdateUIByBountyLv();
	}

	public void SetQueueShow(object obj = null)
	{
		if (!TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.Queue))
		{
			_view.queues.SetActive(value: false);
			return;
		}
		if (GameUtil.IsInWorldMap())
		{
			_view.queues.SetActive(Settings.mainui_sidebar_showup_world == 1);
		}
		else if (GameUtil.IsInHomeMap())
		{
			if (GameUtil.IsInCity())
			{
				_view.queues.SetActive(Settings.mainui_sidebar_showup_city == 1);
			}
			else
			{
				_view.queues.SetActive(Settings.mainui_sidebar_showup_explore == 1);
			}
		}
		else
		{
			_view.queues.SetActive(value: false);
		}
		TBaseProxy<SeasonStormProxy>.instance.ShowNormalFx(GameUtil.IsInHomeMap() && GameUtil.IsInCity());
	}

	public void ExchangeUpdate(object obj)
	{
		RefreshActivity();
		RefreshShopRed();
	}

	public void SetPlayerPos(float x, float y)
	{
		if (!isShowJoy)
		{
			MapTeamFacade.instance.StopMove();
			return;
		}
		if (x == 0f && y == 0f)
		{
			MapTeamFacade.instance.StopMove(stopMoveView: true);
			if (HomeMapSetting.ABTestType != ABTestType.A && _view.joystickArrow != null && _view.joystickArrow.gameObject.activeSelf)
			{
				_view.joystickArrow.gameObject.SetActive(value: false);
			}
			return;
		}
		if (HomeMapSetting.ABTestType != ABTestType.A && _view.joystickArrow != null)
		{
			if (!_view.joystickArrow.gameObject.activeSelf)
			{
				_view.joystickArrow.gameObject.SetActive(value: true);
			}
			if (_view.joystickThumbRectTransform != null)
			{
				Vector2 normalized = new Vector2(x, y).normalized;
				Vector2 vector = ((!(normalized.sqrMagnitude > 0.01f)) ? Vector2.zero : (normalized * 200f));
				Vector2 screenPoint = UIContainer.mainCamera.WorldToScreenPoint(MapTeamFacade.instance.GetTeamAvatarCenter());
				RectTransformUtility.ScreenPointToLocalPointInRectangle(UIContainer.uiLayer, screenPoint, UIContainer.uiCamera, out var localPoint);
				_view.joystickArrow.anchoredPosition = vector + localPoint + new Vector2(0f, 20f);
				if (normalized.sqrMagnitude > 0.01f)
				{
					float z = Mathf.Atan2(y, x) * 57.29578f + 90f;
					_view.joystickArrow.rotation = Quaternion.Euler(0f, 0f, z);
				}
				else
				{
					_view.joystickArrow.rotation = Quaternion.Euler(0f, 0f, 90f);
				}
			}
		}
		FightUtils.ignoreCull = false;
		MapTeamAutoMoveUtil.StopAutoMove();
		MapTeamFacade.instance.InputMove(new Vector2(x, y));
	}

	private void OnHideMainUI(object isHide)
	{
		if (_view == null && !(bool)isHide)
		{
			ApplicationFacade.instance.SendNotification("show_main_ui");
			return;
		}
		bool flag = (bool)isHide;
		if (_view != null && _view.gameObject != null)
		{
			_view.mainUIAniCtrl.Rebind();
			_view.gameObject.SetActive(!flag);
		}
	}

	private void OnPlayHideMainUIAnim(object isHide)
	{
		if (_view == null)
		{
			Logger.Error("OnPlayHideMainUIAnim view is null");
			return;
		}
		_view.PlayHideAnim((bool)isHide);
		if (!(bool)isHide)
		{
			TryPlayResourceRollAnim();
		}
		else
		{
			GlobalScheduler.RemoveLimitUpdator(ref dealyResourceRollAnim);
		}
	}

	private void TryPlayResourceRollAnim()
	{
		GlobalScheduler.RemoveLimitUpdator(ref dealyResourceRollAnim);
		dealyResourceRollAnim = GlobalScheduler.CallOnce(1f, (int a, object b, UpdateTimeInfo c) =>
		{
			if (_view != null && _view.seasonTopResourceInfoComponent.CheckShowResourceRollAnim())
			{
				_view.ShowRollAnim();
			}
		});
	}

	private void OnDirectHideMainUIAnim(object isHide)
	{
		if (_view == null)
		{
			Logger.Error("OnPlayHideMainUIAnim view is null");
		}
		else
		{
			_view.HideMainUIDirectly();
		}
	}

	private void OnAssemblyClick()
	{
		TBaseProxy<AllianceAssemblyProxy>.instance.reqAllianceAssemblyTabType = 0;
		AllianceAssemblyProxy.ReqGetRallyListHandler();
	}

	private void OnTeamClick()
	{
		if (!MapTeamFacade.instance.IsOutFight())
		{
			GameUtil.ShowTips("map_event_ui_1");
			return;
		}
		Dictionary<string, object> body = new Dictionary<string, object>(1)
		{
			{
				"type",
				PsTeamType.SLG
			},
			{ "index", 2 },
			{ "isShowList", false }
		};
		ApplicationFacade.instance.SendNotification(TeamUtils.GetTeamPanelNotifyStr(), body);
	}

	private void OnMailBtnClick()
	{
		if (TBaseProxy<SwitchProxy>.instance.IsContainSwitchName("new_mail"))
		{
			MailVersion mailVersion = ((!GameUtil.PlayerPrefsGetBool("is_show_new_report", defaultVal: true)) ? MailVersion.V1 : MailVersion.V2);
			if (MailVersionFacade.Instance.VersionValue != mailVersion)
			{
				MailVersionFacade.Instance.VersionValue = mailVersion;
			}
		}
		TBaseProxy<MailProxy>.instance.SyncReportHeroSkinSetting();
		ApplicationFacade.instance.SendNotification("show_mail_catalog_panel");
		_view.mailTips.SetActive(value: false);
		GlobalScheduler.RemoveLimitUpdator(ref _mailUpdater);
	}

	private void OnWorldBtnClick()
	{
		if (!TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.BigMap))
		{
			GameUtil.ShowTips(TBaseProxy<FunctionProxy>.instance.GetUnopenFunctionTipWithSwitch(106));
			FunctionUtils.JumpToUnOpenFunctionPosition(FunctionType.BigMap);
		}
		else if (HomeMapFacade.instance.curIndex != HomeMapSetting.CITY_MAP_INDEX || (!MapTeamFacade.instance.isInHome && !HomeMapFacade.instance.loadingScene))
		{
			ConfirmView.ConfirmViewContext confirmViewContext = ConfirmView.ConfirmViewContext.Allocate();
			confirmViewContext.alertKey = "UI_Common_Tips_007";
			confirmViewContext.alertSaveKey = "AdvToWorldMap";
			confirmViewContext.checkAlert = true;
			confirmViewContext.alertDefaultValue = false;
			ConfirmView.CreateAndShow(Language.GetContent("ui_tips_title"), Language.GetContent("UI_Go_SLG_Confirm"), (ConfirmView confirmView) =>
			{
				if (confirmView != null)
				{
					confirmView.okHandler += GoToWorld;
				}
				else
				{
					GoToWorld();
				}
			}, 10, null, "ui_ok_btn", "ui_cancel_btn", TextAlignmentOptions.Left, confirmViewContext);
		}
		else
		{
			GoToWorld();
		}
	}

	private void OnLoserProtectBtnClick()
	{
		ApplicationFacade.instance.SendNotification("show_loser_protect_panel");
	}

	private void OnPowerDetailClick()
	{
		ApplicationFacade.instance.SendNotification("ShowPowerDetailPanel", new PlayerPowerDetailVo(TBaseProxy<PowerProxy>.instance.GetPowerMap()));
	}

	private void GoToWorld(object obj = null)
	{
		TBaseProxy<TeamProxy>.instance.SetStoryTeamIndex(0);
		HomeMapFacade.instance.curIndex = HomeMapSetting.CITY_MAP_INDEX;
		if (TBaseProxy<PlayerInfoProxy>.instance.buildMode != 2 && TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.BuildMode))
		{
			CgSavePersonalSetting cgSavePersonalSetting = new CgSavePersonalSetting();
			cgSavePersonalSetting.Setting = new List<PsPersonalSettingInfo>
			{
				new PsPersonalSettingInfo
				{
					SettingType = PsPersonalSettingType.CITY_MOD,
					Value = 2
				}
			};
			NetFacade.instance.SendMessage(cgSavePersonalSetting);
		}
		TBaseProxy<PlayerInfoProxy>.instance.buildMode = 2;
		OnChangeScene();
	}

	private void OnCityBtnClick()
	{
		if (canBuildTeleDoor)
		{
			canBuildTeleDoor = false;
			GlobalScheduler.CallOnce(3f, (int a1, object b1, UpdateTimeInfo c1) =>
			{
				canBuildTeleDoor = true;
			});
			TBaseProxy<HeroProxy>.instance.BuildTeleDoor();
		}
	}

	private void OnMapBtnClick()
	{
		Dictionary<string, object> eventInfoMap = new Dictionary<string, object>(1) { { "type", 3 } };
		GameUtil.SendToBI("MainUI_click", eventInfoMap);
		HomeMapFacade.instance.transSource = 1;
		ApplicationFacade.instance.SendNotification("show_small_map");
	}

	private void OnBackHomeBtnClick()
	{
		if (!isPlayingAdventureSuccess)
		{
			Dictionary<string, object> eventInfoMap = new Dictionary<string, object>(1) { { "type", 3 } };
			GameUtil.SendToBI("MainUI_click", eventInfoMap);
		}
		HomeMapFacade.instance.TranslateToAdventureEntrance();
	}

	private void OnReturnBtnClick()
	{
		HomeMapFacade.instance.TranslateToHome();
	}

	private void RegisterSubMediator(AbstractUIMediator subMediator)
	{
		ApplicationFacade.instance.RegisterMediator(subMediator);
		_registeredSubMediators.Add(subMediator.MediatorName);
	}

	public override void OnRemove()
	{
		if (_vipLevelNewRedDotCallback != null)
		{
			TBaseProxy<RedDotProxy>.instance.RemoveListener("mainUiVip/season_gift_new", _vipLevelNewRedDotCallback);
			_vipLevelNewRedDotCallback = null;
		}
		if (_botRTween != null)
		{
			_botRTween.Kill();
			_botRTween = null;
		}
		_botRArrowRect = null;
		_botRHideObjects = null;
		_botRContentObjects = null;
		_botRKeepObjects = null;
		_botRAllObjects = null;
		_botRCorners = null;
		_botRLayoutGroup = null;
		_botRCanvasGroups = null;
		_botRRectCache = null;
		_botRKeepOriginalY = null;
		_bountyInviteRect = null;
		_warWarningRender?.Dispose();
		_warWarningRender = null;
		_buildingListBtnRender?.Dispose();
		_buildingListBtnRender = null;
		_taskMediator = null;
		_vnReq?.Dispose();
		_vnReq = null;
		if (_viewRequest != null)
		{
			_viewRequest.Dispose();
			_viewRequest = null;
		}
		if (_view != null && _view.worldBtn != null)
		{
			GameUtil.RemoveSubscribeNotificationListener(_view.worldBtn.gameObject);
		}
		if (_view != null && _view.MailBtn != null)
		{
			GameUtil.RemoveSubscribeNotificationListener(_view.MailBtn.gameObject);
		}
		GlobalScheduler.RemoveLimitUpdator(ref villageUpdater);
		queuePrefabRequest?.Dispose();
		queuePrefabRequest = null;
		if (_levelUpUpdator != 0)
		{
			GlobalScheduler.RemoveLimitUpdator(ref _levelUpUpdator);
		}
		if (_view != null)
		{
			int count = _registeredSubMediators.Count;
			for (int i = 0; i < count; i++)
			{
				ApplicationFacade.instance.RemoveMediator(_registeredSubMediators[i]);
			}
			_registeredSubMediators.Clear();
			ResourceFacade.instance.Unload(_view.gameObject);
			_view.Dispose();
			_view = null;
		}
		GlobalScheduler.RemoveLimitUpdator(ref _timerDriverID);
		effectSubLogic?.Dispose();
		fightSubLogic?.Dispose();
		dungeonArtifact?.Dispose();
		GlobalScheduler.RemoveLimitUpdator(ref dealyResourceRollAnim);
	}

	public void ShowJoy(object obj)
	{
		if (_view == null)
		{
			return;
		}
		if (_currType == MainUIType.WorldMain)
		{
			LoggerEx.RunTimeInfo("[joystick]在世界中收到异常展示摇杆请求！！", displayStack: true);
		}
		if (MapTeamFacade.instance.isInHome || _currType == MainUIType.WorldMain)
		{
			isShowJoy = false;
			_view.joystick.gameObject.SetActive(value: false);
			_view.joyShow.SetActive(value: false);
			return;
		}
		isShowJoy = true;
		if (obj != null)
		{
			_view.joyShow.transform.localPosition = new Vector3(0f, -1000f, 0f);
			DOTween.To(() => _view.joyShow.transform.localPosition, (Vector3 x) =>
			{
				_view.joyShow.transform.localPosition = x;
			}, _view.joystick.transform.localPosition, 0.3f).OnComplete(() =>
			{
				_view.joystick.gameObject.SetActive(isShowJoy);
				_view.joyShow.SetActive(value: false);
			});
		}
		else
		{
			_view.joystick.gameObject.SetActive(isShowJoy);
		}
		CameraScroller.instance.SetCanMoved(canMove: false);
	}

	public void HideJoy(object obj)
	{
		if (_view == null)
		{
			return;
		}
		isShowJoy = false;
		MapTeamFacade.instance.StopMove();
		_view.joystick.gameObject.SetActive(value: false);
		_view.joyShow.SetActive(value: false);
		if (obj != null)
		{
			_view.joyShow.transform.localPosition = new Vector3(0f, -400f, 0f);
			_view.joyShow.SetActive(value: true);
			DOTween.To(() => _view.joyShow.transform.localPosition, (Vector3 x) =>
			{
				_view.joyShow.transform.localPosition = x;
			}, new Vector3(0f, -1000f, 0f), 0.2f).OnComplete(() =>
			{
			});
		}
		CameraScroller.instance.SetCanMoved(canMove: true);
	}

	private void OnPlayerLevelUp(object obj = null)
	{
		RefreshActivity();
		ShowLvUpSpineAnim();
		RefreshBuildRedPoint();
	}

	private void OnRoleLevelChangedForVnWebConfirm(object obj = null)
	{
		TBaseProxy<CommonProxy>.instance.OnRoleLevelChangedForVnWebConfirm();
	}

	private void RefreshActivity(object obj = null)
	{
		RefreshUiVisibility();
		_view.vipBtn.gameObject.SetActive(TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.VIP) && !ShopUtils.IsReviewState());
	}

	private void ShowLvUpSpineAnim()
	{
		AudioFacade.PlayOnce("PlayerLevelUp");
		_view.playerLvTxt.text = TBaseProxy<PlayerInfoProxy>.instance.self.roleLevel.ToString();
		_view.spinePlayerLvUp.gameObject.SetActive(value: true);
		_view.spinePlayerLvUp.AnimationState.SetAnimation(0, "animation", loop: false);
		float duration = _view.spinePlayerLvUp.SkeletonData.FindAnimation("animation").Duration;
		if (_levelUpUpdator != 0)
		{
			GlobalScheduler.RemoveLimitUpdator(ref _levelUpUpdator);
		}
		_levelUpUpdator = GlobalScheduler.CallOnce(duration, (int x, object y, UpdateTimeInfo z) =>
		{
			_view.spinePlayerLvUp.gameObject.SetActive(value: false);
		});
	}

	public void ShowCurSceneItem(object obj)
	{
		MapMeta meta = MetaBase<MapMeta, MapMetaBuilder>.GetMeta(Convert.ToInt32(obj));
		if (meta == null)
		{
			return;
		}
		for (int i = 0; i < 2; i++)
		{
			if (i >= meta.mapItems.Length)
			{
				_view.gameobjItemList[i].SetActive(value: false);
				continue;
			}
			if (meta.mapItems[i] < 0)
			{
				_view.gameobjItemList[i].SetActive(value: false);
				continue;
			}
			_view.gameobjItemList[i].SetActive(value: true);
			GoodsMeta meta2 = MetaBase<GoodsMeta, GoodsMetaBuilder>.GetMeta(meta.mapItems[i]);
			_view.itemList[i].itemId = meta2.id;
			SpriteAtlasWrapper.SetSpriteToImageAsync(meta2.iconAtlas, meta2.icon, _view.itemList[i].Icon);
		}
		UpdateItemCount(null);
	}

	public void UpdateItemCount(object obj)
	{
		for (int i = 0; i < 2; i++)
		{
			if (_view.gameobjItemList[i].activeSelf)
			{
				_view.itemList[i].text.text = TBaseProxy<BagProxy>.instance.GetItemCount(_view.itemList[i].itemId).ToString();
				_view.itemList[i].slider.value = (float)TBaseProxy<BagProxy>.instance.GetItemCount(_view.itemList[i].itemId) / 9999f;
			}
		}
		RefreshBuildRedPoint();
		RefreshShopRed();
	}

	private void SetCityTime()
	{
		_cityTimer = CityTimelineFacade.instance.timer;
		GlobalScheduler.RemoveLimitUpdator(ref _timerDriverID);
		_timerDriverID = GlobalScheduler.AddTimeLimitUpdator(1f, RefreshCityTime);
	}

	private void RefreshCityTime(int a, object b, UpdateTimeInfo c)
	{
		_cityTimer++;
		if (_cityTimer >= CitySettings.oneDayTime)
		{
			_cityTimer = 0;
		}
		if (isStartAdventure)
		{
			MapInstanceMeta meta = MetaBase<MapInstanceMeta, MapInstanceMetaBuilder>.GetMeta(HomeMapFacade.instance.curInstance);
			if (meta.time_limit > 0)
			{
				_ = meta.raid_inlet;
				int num = TBaseProxy<AdventureProxy>.instance.GetAdventureEndTime();
				if (num < 0)
				{
					num = startAdventureTime + meta.time_limit;
				}
				if (num > ClientConfig.serverTime)
				{
					int value = num - ClientConfig.serverTime;
					TimeSpan t = new TimeSpan(0, 0, Convert.ToInt32(value));
					_view.cutDown.text = Language.GetContent("Raid_BattaleField_12") + " " + TimeUtil.GetCutDownString(t);
				}
				else
				{
					_view.cutDownBg.SetActive(value: false);
					isStartAdventure = false;
					_view.cutDown.text = "";
					HomeMapFacade.instance.TranslateToAdventureEntrance();
				}
			}
			else
			{
				_view.cutDownBg.SetActive(value: false);
				_view.cutDown.text = "";
			}
		}
		if (isEndAdventure)
		{
			exitTime--;
			if (exitTime > 0)
			{
				TimeSpan t2 = new TimeSpan(0, 0, Convert.ToInt32(exitTime));
				_view.exitCutDown.text = TimeUtil.GetCutDownString(t2);
			}
			else
			{
				_view.exitCutDown.text = Language.GetContent("UI_Common_Btn_025");
				isEndAdventure = false;
				exitTime = 0;
			}
		}
	}

	public void UpdateMailRedPoint(object obj)
	{
		_view.mailRedPoint.SetActive(TBaseProxy<MailProxy>.instance.GetTotalMailUnReadCount() > 0);
		_view.mailRedPointNum.text = ((TBaseProxy<MailProxy>.instance.GetTotalMailUnReadCount() >= 99) ? "···" : TBaseProxy<MailProxy>.instance.GetTotalMailUnReadCount().ToString());
	}

	public void ShowNewMailTips(object obj)
	{
		if (_mailUpdater != 0)
		{
			return;
		}
		MailDataInfoVO mailDataInfoVO = (MailDataInfoVO)obj;
		_view.mailTips.gameObject.SetActive(value: true);
		if (mailDataInfoVO.mailType == PsMailType.Scout)
		{
			ScoutInfoVo contentData = mailDataInfoVO.contentData;
			_view.mailTipTitle.text = string.Format(mailDataInfoVO.title, contentData?.role?.username);
			_view.mailTipDesc.text = string.Empty;
		}
		else
		{
			_view.mailTipTitle.text = (mailDataInfoVO.isWin ? Language.GetContent("UI_Combat_002") : Language.GetContent("UI_Combat_001"));
			_view.mailTipDesc.text = mailDataInfoVO.title;
		}
		_mailUpdater = GlobalScheduler.CallOnce(Settings.email_battle_report_bubble_duration, (int a1, object b1, UpdateTimeInfo c1) =>
		{
			if (_view != null && _view.mailTips != null)
			{
				_view.mailTips.gameObject.SetActive(value: false);
			}
			GlobalScheduler.RemoveLimitUpdator(ref _mailUpdater);
		});
	}

	public void EnterSafeAreaHandler(object obj)
	{
		UIEnterSafeAreaHandler();
		_view.buildModeToggle.gameObject.SetActive(value: false);
		_view.timelineRect.SetActive(value: false);
		RefreshBuildBtn();
		SetQueueShow();
		if (GameUtil.IsInHomeMap() && !GameUtil.IsOutVillage() && !isFirstEnterSafeArena)
		{
			TBaseProxy<FirstRechargeProxy>.instance.TriggerFirstPanel(FirstRechargeProxy.ETriggerFirstPanelReason.OnBackHome);
		}
		isFirstEnterSafeArena = false;
	}

	public void LeaveSafeAreaHandler(object obj)
	{
		UILeaveSafeAreaHandler();
		_view.timelineRect.SetActive(value: false);
		if (IsFuncUnlock(FunctionType.BuildMode))
		{
			if (TBaseProxy<PlayerInfoProxy>.instance.buildMode != 2 && TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.BuildMode))
			{
				CgSavePersonalSetting cgSavePersonalSetting = new CgSavePersonalSetting();
				cgSavePersonalSetting.Setting = new List<PsPersonalSettingInfo>
				{
					new PsPersonalSettingInfo
					{
						SettingType = PsPersonalSettingType.CITY_MOD,
						Value = 2
					}
				};
				NetFacade.instance.SendMessage(cgSavePersonalSetting);
			}
			TBaseProxy<PlayerInfoProxy>.instance.buildMode = 2;
			CheckToggleState();
		}
		RefreshBuildBtn();
		SetQueueShow();
	}

	public void UIEnterSafeAreaHandler(object obj = null)
	{
		RefreshUiVisibility();
		SendNotification("update_mail_unread_data");
		SendNotification("on_get_attack_relic");
	}

	public void UILeaveSafeAreaHandler(object obj = null)
	{
		RefreshUiVisibility();
		SendNotification("update_mail_unread_data");
		SendNotification("on_get_attack_relic");
	}

	public void OnVipBtnClick()
	{
		AudioFacade.PlayOnce("UI_button_click");
		ApplicationFacade.instance.SendNotification("show_player_vip_panal");
	}

	public void OnShop()
	{
		ApplicationFacade.instance.SendNotification("show_shop_panel");
	}

	public void OnMod()
	{
		SendNotification("ShowModFuncPanel");
	}

	public void ChangeBuildMode()
	{
		if (TBaseProxy<PlayerInfoProxy>.instance.buildMode == 2)
		{
			Action<int> body = (int teamId) =>
			{
				TBaseProxy<TeamProxy>.instance.SetStoryTeamIndex(teamId);
				MapTeamFacade.instance.SelectTeamInStory(teamId);
				TBaseProxy<PlayerInfoProxy>.instance.SetCityBuildMode(1);
				CheckToggleState();
				MapTeamFacade.instance.ActiveChangeBuildMode();
				SendNotification("show_notice", Language.GetContent("citybuilding_mode_yaogan"));
			};
			ApplicationFacade.instance.SendNotification("show_team_select_panel", body);
		}
		else
		{
			TBaseProxy<PlayerInfoProxy>.instance.SetCityBuildMode(2);
			CheckToggleState();
			MapTeamFacade.instance.ActiveChangeBuildMode();
			SendNotification("show_notice", Language.GetContent("citybuilding_mode_jianzao"));
		}
	}

	public void CheckToggleState()
	{
		if (TBaseProxy<PlayerInfoProxy>.instance.buildMode == 2)
		{
			if (_view.joyOn.activeSelf)
			{
				_view.joyOn.SetActive(value: false);
				_view.dragOn.SetActive(value: true);
				_view.bgOn.transform.localPosition = new Vector3(31.5f, 0.5f, 0f);
			}
		}
		else if (!_view.joyOn.activeSelf)
		{
			_view.joyOn.SetActive(value: true);
			_view.dragOn.SetActive(value: false);
			_view.bgOn.transform.localPosition = new Vector3(-31.5f, 0.5f, 0f);
		}
	}

	private void RefreshTavernBtnState()
	{
		bool flag = !GameUtil.IsInWorldMap() && !MapTeamFacade.instance.isInHome && CityUtils.IsBuildingActiveByMetaId(BuildingId.Bar);
		_view.btnTavernGo.SetActive(flag);
		if (flag)
		{
			ApplicationFacade.instance.SendNotification("update_main_ui_tavern_repoint");
		}
	}

	public void OnLoserProtectReportUpdate(object obj = null)
	{
		bool flag = TBaseProxy<LoserProtectProxy>.instance.hasNewData || TBaseProxy<LoserProtectProxy>.instance.hasReport;
		if (_view != null && _view.loserProtectBtn != null && _view.loserProtectBtn.gameObject.activeSelf != flag)
		{
			_view.loserProtectBtn.gameObject.SetActive(flag);
		}
	}

	public void ShowAdventureSuccess(object obj)
	{
		exitTime = -1;
		isEndAdventure = true;
		if (HomeMapFacade.instance.GetMapInstanceType(HomeMapFacade.instance.curInstance) != MapInstanceType.AdventureMap)
		{
			exitTime = Settings.map_dungeon_quit_time;
			TimeSpan t = new TimeSpan(0, 0, Convert.ToInt32(exitTime));
			_view.exitCutDown.text = TimeUtil.GetCutDownString(t);
		}
		_view.exitAnim.enabled = true;
		_view.allCompeleteAnimGo.SetActive(value: true);
		if (isPlayingAdventureSuccess)
		{
			return;
		}
		isPlayingAdventureSuccess = true;
		_view.finishState.SetActive(value: true);
		MapInstanceMeta meta = MetaBase<MapInstanceMeta, MapInstanceMetaBuilder>.GetMeta((int)obj);
		SpriteAtlasWrapper.SetSpriteToImageAsync("Atlas/UI_Combat", $"Dungeon_0{meta.type}", _view.success_icon);
		float delayTime = 0.02f;
		_adventureSuccessUpdater = GlobalScheduler.CallOnce(delayTime, (int x2, object y2, UpdateTimeInfo z2) =>
		{
			_view.adventureSuccess.gameObject.SetActive(value: true);
			_view.adventureSuccess.AnimationState.SetAnimation(0, "animation", loop: false);
			float duration = _view.adventureSuccess.SkeletonData.FindAnimation("animation").Duration;
			_adventureSuccessUpdater = GlobalScheduler.CallOnce(duration, (int num, object obj2, UpdateTimeInfo updateTimeInfo) =>
			{
				_view.adventureSuccess.gameObject.SetActive(value: false);
				_view.allCompeleteGo.SetActive(value: true);
				isPlayingAdventureSuccess = false;
				_adventureSuccessUpdater = 0;
			});
		});
	}

	public void JumpToWorld(object obj)
	{
		OnWorldBtnClick();
	}

	private void UpdateTeamRedPoint(object data)
	{
		bool active = (bool)data;
		teamBtnSkin.redDot.SetActive(active);
	}

	public void ShowDungeonMainUI()
	{
		bool flag = TBaseProxy<AdventureProxy>.instance.IsAdventureFinish(HomeMapFacade.instance.curInstance);
		_view.exitAnim.enabled = flag;
		_view.allCompeleteAnimGo.SetActive(flag);
		if (_adventureSuccessUpdater == 0)
		{
			_view.allCompeleteGo.SetActive(flag);
		}
		MapInstanceMeta meta = MetaBase<MapInstanceMeta, MapInstanceMetaBuilder>.GetMeta(HomeMapFacade.instance.curInstance);
		MapMeta meta2 = MetaBase<MapMeta, MapMetaBuilder>.GetMeta(meta.map_id);
		_view.name.text = Language.GetContent(meta2.map_name);
		MapInstanceUtil.TryParseGetMapInstanceFinishStr(meta, out var finishStr);
		_view.finishParam.text = finishStr;
		List<CommonItemVO> dropReward = meta.GetDropReward();
		_view.dungeonRewardGo.SetActive(dropReward != null);
		if (dropReward != null)
		{
			if (dropReward.Count > 2)
			{
				_view.dungeonRewardLayout.constraintCount = 3;
			}
			else
			{
				_view.dungeonRewardLayout.constraintCount = 2;
			}
			_view.dungeonRewardList.data = dropReward;
		}
	}

	public void StartTower(object obj = null)
	{
		if (obj != null)
		{
			if ((bool)obj)
			{
				ApplicationFacade.instance.SendNotification("show_arena_panel");
				TBaseProxy<ArenaProxy>.instance.isInArena = true;
			}
			else
			{
				TBaseProxy<ArenaProxy>.instance.isInArena = false;
				MapItemEntityFacade.instance.Pause(isPause: false);
			}
		}
	}

	public void RefreshUiVisibility()
	{
		bool flag = GameUtil.IsOutVillage();
		bool flag2 = GameUtil.IsInHomeMap();
		bool flag3 = _currType == MainUIType.WorldMain && !WorldMapProxy.IsSelfWorld() && !WorldMapProxy.IsKvkMap();
		int num;
		int num2;
		if (FocusModeUtil.isFocusModeActive)
		{
			num = ((_currType == MainUIType.WorldMain) ? 1 : 0);
			if (num != 0)
			{
				num2 = ((!FocusModeUtil.IsItemShown(FocusModeItemType.ActivityShop)) ? 1 : 0);
				goto IL_004b;
			}
		}
		else
		{
			num = 0;
		}
		num2 = 0;
		goto IL_004b;
		IL_004b:
		bool flag4 = (byte)num2 != 0;
		bool flag5 = num != 0 && !FocusModeUtil.IsItemShown(FocusModeItemType.Task);
		bool flag6 = num != 0 && !FocusModeUtil.IsItemShown(FocusModeItemType.MailBagHero);
		RefreshEnergyShow();
		RefreshWorldAreaState();
		_view.shopArea.SetActive((!flag4 && TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.Shop) && !flag) & flag2);
		_view.buildingListEnterGo.SetActive((TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.BuildingList) && !flag) & flag2);
		if (_currType != MainUIType.WorldMain || TBaseProxy<WorldMapProxy>.instance.status.viewport.zoomLevel == 0)
		{
			_view.MailArea.SetActive(TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.Mail) && (!flag || !flag2));
			_view.allianceArea.SetActive(TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.Alliance) && !flag3);
			_view.heroarea.SetActive(!flag6 || !_isBotRCollapsed);
			_view.bagGo.SetActive(!flag6 || !_isBotRCollapsed);
		}
		int baseIdWithoutABTest = HomeMapSetting.GetBaseIdWithoutABTest(HomeMapFacade.instance.curIndex);
		_view.cityArea.SetActive(((baseIdWithoutABTest > 1 && baseIdWithoutABTest < 100) | flag) && TBaseProxy<FunctionProxy>.instance.CheckFunctionOpenWithSwitch(107));
		_view.likeTipsBtn.gameObject.SetActive(value: false);
		RefreshTavernBtnState();
		FunctionMeta meta = MetaBase<FunctionMeta, FunctionMetaBuilder>.GetMeta(101);
		meta._condition.Refresh();
		bool flag7 = meta._condition?.completed ?? false;
		_view.mapGo.gameObject.SetActive(flag7 & flag & flag2);
		_view.quickhomeBtnGo.SetActive(TBaseProxy<SwitchProxy>.instance.IsContainSwitchName("home_func") && GameUtil.IsInHomeMap() && GameUtil.IsInCity());
		bool active = (GameUtil.IsInCity() || GameUtil.IsInWorldMap()) && TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.RenaissanceTask) && !flag5;
		_view.taskChapterArea.SetActive(active);
		bool active2 = (GameUtil.IsInCity() || GameUtil.IsInWorldMap()) && TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.RenaissanceTask);
		_view.quickIconSkinObj.SetActive(active2);
		RefreshTeamBtnGroup();
		int buildingLevel = TBaseProxy<BuildingProxy>.instance.GetBuildingLevel(117);
		if (effectBgObj != null)
		{
			effectBgObj.SetActive(_currType == MainUIType.Normal && buildingLevel >= Settings.snow_effect_level && !flag);
		}
		EnforceBotRCollapseState();
	}

	private void OnFocusModeChanged(object obj)
	{
		if (_view != null)
		{
			RefreshUiVisibility();
			bool flag = !FocusModeUtil.IsItemShown(FocusModeItemType.RetractTroops);
			ApplicationFacade.instance.SendNotification("HIDE_MARCH_QUEUE_FOR_FOCUS_MODE", flag);
			RefreshCollapseArrowVisible();
		}
	}

	private void RefreshCollapseArrowVisible()
	{
		if (!FocusModeUtil.isFocusModeActive || _currType != MainUIType.WorldMain)
		{
			_view.botRArrowBtn.gameObject.SetActive(value: false);
			bool flag = TBaseProxy<WorldMapProxy>.instance.status.viewport.zoomLevel == 0;
			if (_isBotRCollapsed || _botRTween != null)
			{
				if (flag)
				{
					PlayBotRAnimation(shouldExpand: true);
					return;
				}
				RestoreBotRCollapseState();
				SetElementsActive(value: false);
			}
			else if (!flag)
			{
				SetElementsActive(value: false);
			}
			return;
		}
		_view.botRArrowBtn.gameObject.SetActive(value: true);
		if (!FocusModeUtil.IsItemShown(FocusModeItemType.MailBagHero) && !_isBotRCollapsed)
		{
			if (_botRTween == null)
			{
				RefreshBotRManualLayout();
			}
			PlayBotRAnimation(shouldExpand: false);
		}
		else if (_botRTween == null)
		{
			RefreshBotRManualLayout();
		}
	}

	private void UpdateBotRArrowPosition()
	{
		if (_botRArrowRect == null || _botRContentObjects == null)
		{
			return;
		}
		RectTransform rectTransform = _botRArrowRect.parent as RectTransform;
		if (rectTransform == null)
		{
			return;
		}
		float num = float.MinValue;
		bool flag = false;
		if (_botRCorners == null)
		{
			_botRCorners = HostArray<Vector3>.Create(4);
		}
		foreach (GameObject botRContentObject in _botRContentObjects)
		{
			if (!botRContentObject.activeSelf)
			{
				continue;
			}
			if (botRContentObject == _view.fastJoinAssemblyArea)
			{
				RectTransform cachedRect = GetCachedRect(botRContentObject);
				for (int i = 0; i < cachedRect.childCount; i++)
				{
					RectTransform rectTransform2 = cachedRect.GetChild(i) as RectTransform;
					if (!(rectTransform2 == null) && rectTransform2.gameObject.activeSelf)
					{
						rectTransform2.GetWorldCorners(_botRCorners);
						float y = rectTransform.InverseTransformPoint(_botRCorners[1]).y;
						if (y > num)
						{
							num = y;
							flag = true;
						}
					}
				}
			}
			else
			{
				GetCachedRect(botRContentObject).GetWorldCorners(_botRCorners);
				float y2 = rectTransform.InverseTransformPoint(_botRCorners[1]).y;
				if (y2 > num)
				{
					num = y2;
					flag = true;
				}
			}
		}
		if (_bountyInviteRect != null && _bountyInviteVisible && _view.bountyInviteArea.activeInHierarchy)
		{
			_bountyInviteRect.GetWorldCorners(_botRCorners);
			float y3 = rectTransform.InverseTransformPoint(_botRCorners[1]).y;
			if (y3 > num)
			{
				num = y3;
				flag = true;
			}
		}
		if (flag)
		{
			float y4 = num + 81f - rectTransform.rect.height;
			_botRArrowRect.anchoredPosition = new Vector2(_botRArrowRect.anchoredPosition.x, y4);
		}
	}

	private void InitCollapseArrowButtons()
	{
		_botRArrowRect = _view.botRArrowBtn.GetComponent<RectTransform>();
		_view.botRArrowBtn.onClick.RemoveAllListeners();
		_view.botRArrowBtn.onClick.AddListener(OnBotRCollapseArrowClick);
		_view.botRArrowBtn.gameObject.SetActive(value: false);
		_botRLayoutGroup = _view.funcRRect.GetComponent<VerticalLayoutGroup>();
		_botRSpacing = ((_botRLayoutGroup != null) ? _botRLayoutGroup.spacing : 0f);
		_botRPaddingBottom = ((_botRLayoutGroup != null) ? ((float)_botRLayoutGroup.padding.bottom) : 0f);
		_bountyInviteRect = _view.bountyInviteArea.transform as RectTransform;
		_bountyInviteVisible = false;
		_botRHideObjects = new List<GameObject> { _view.heroarea, _view.bagGo };
		_botRKeepObjects = new List<GameObject> { _view.allianceArea, _view.MailArea, _view.worldArea };
		_botRAllObjects = new List<GameObject> { _view.worldArea, _view.MailArea, _view.allianceArea, _view.bagGo, _view.heroarea, _view.assemblyArea };
		_botRContentObjects = new HashSet<GameObject> { _view.allianceArea, _view.MailArea, _view.cityArea, _view.heroarea, _view.bagGo, _view.worldArea, _view.assemblyArea, _view.fastJoinAssemblyArea };
		_botRCanvasGroups = new Dictionary<GameObject, CanvasGroup>();
		_botRKeepOriginalY = new Dictionary<RectTransform, float>();
		_botRRectCache = new Dictionary<GameObject, RectTransform>();
		foreach (GameObject botRHideObject in _botRHideObjects)
		{
			_botRRectCache[botRHideObject] = botRHideObject.GetComponent<RectTransform>();
		}
		foreach (GameObject botRKeepObject in _botRKeepObjects)
		{
			_botRRectCache[botRKeepObject] = botRKeepObject.GetComponent<RectTransform>();
		}
		foreach (GameObject botRAllObject in _botRAllObjects)
		{
			if (!_botRRectCache.ContainsKey(botRAllObject))
			{
				_botRRectCache[botRAllObject] = botRAllObject.GetComponent<RectTransform>();
			}
		}
		foreach (GameObject botRContentObject in _botRContentObjects)
		{
			if (!_botRRectCache.ContainsKey(botRContentObject))
			{
				_botRRectCache[botRContentObject] = botRContentObject.GetComponent<RectTransform>();
			}
		}
	}

	private CanvasGroup GetOrAddCanvasGroup(GameObject go)
	{
		if (_botRCanvasGroups.TryGetValue(go, out var value) && value != null)
		{
			return value;
		}
		value = go.GetComponent<CanvasGroup>();
		if (value == null)
		{
			value = go.AddComponent<CanvasGroup>();
		}
		_botRCanvasGroups[go] = value;
		return value;
	}

	private RectTransform GetCachedRect(GameObject go)
	{
		if (_botRRectCache != null && _botRRectCache.TryGetValue(go, out var value))
		{
			return value;
		}
		return go.GetComponent<RectTransform>();
	}

	private void OnBotRCollapseArrowClick()
	{
		bool shouldExpand = ((_botRTween == null) ? _isBotRCollapsed : (!_botRAnimIsExpanding));
		PlayBotRAnimation(shouldExpand);
	}

	private void PlayBotRAnimation(bool shouldExpand)
	{
		if (_botRTween != null)
		{
			_botRTween.Kill();
			_botRTween = null;
		}
		_botRAnimIsExpanding = shouldExpand;
		if (_botRLayoutGroup != null)
		{
			_botRLayoutGroup.enabled = false;
		}
		if (shouldExpand)
		{
			_isBotRCollapsed = false;
			RefreshUiVisibility();
			foreach (GameObject botRHideObject in _botRHideObjects)
			{
				if (botRHideObject.activeSelf)
				{
					GetOrAddCanvasGroup(botRHideObject).alpha = 0f;
				}
			}
		}
		float num = 0f;
		int num2 = 0;
		foreach (GameObject botRHideObject2 in _botRHideObjects)
		{
			if (botRHideObject2.activeSelf)
			{
				num += GetCachedRect(botRHideObject2).sizeDelta.y;
				num2++;
			}
		}
		if (num2 > 0)
		{
			num += _botRSpacing * (float)num2;
		}
		if (!shouldExpand && _botRKeepOriginalY.Count == 0)
		{
			foreach (GameObject botRKeepObject in _botRKeepObjects)
			{
				RectTransform cachedRect = GetCachedRect(botRKeepObject);
				_botRKeepOriginalY[cachedRect] = cachedRect.anchoredPosition.y;
			}
			_botRArrowExpandedY = _botRArrowRect.anchoredPosition.y;
		}
		else if (shouldExpand)
		{
			_botRKeepOriginalY.Clear();
			foreach (GameObject botRKeepObject2 in _botRKeepObjects)
			{
				if (botRKeepObject2.activeSelf)
				{
					RectTransform cachedRect2 = GetCachedRect(botRKeepObject2);
					_botRKeepOriginalY[cachedRect2] = cachedRect2.anchoredPosition.y + num;
				}
			}
			_botRArrowExpandedY = _botRArrowRect.anchoredPosition.y + num;
		}
		float endValue = _botRArrowExpandedY - num;
		float num3 = 0.3f;
		if (num > 0.01f && _botRKeepObjects.Count > 0)
		{
			GameObject gameObject = _botRKeepObjects[0];
			if (gameObject.activeSelf)
			{
				RectTransform cachedRect3 = GetCachedRect(gameObject);
				float y = cachedRect3.anchoredPosition.y;
				float num4 = (shouldExpand ? _botRKeepOriginalY[cachedRect3] : (_botRKeepOriginalY[cachedRect3] - num));
				float value = Mathf.Abs(y - num4) / num;
				num3 = 0.3f * Mathf.Clamp01(value);
				if (num3 < 0.01f)
				{
					num3 = 0.01f;
				}
			}
		}
		Sequence sequence = DOTween.Sequence();
		sequence.SetEase(Ease.InOutSine);
		if (shouldExpand)
		{
			foreach (GameObject botRHideObject3 in _botRHideObjects)
			{
				if (botRHideObject3.activeSelf)
				{
					sequence.Join(GetOrAddCanvasGroup(botRHideObject3).DOFade(1f, num3));
				}
			}
			foreach (KeyValuePair<RectTransform, float> item in _botRKeepOriginalY)
			{
				sequence.Join(item.Key.DOAnchorPosY(item.Value, num3));
			}
			sequence.Join(_botRArrowRect.DOAnchorPosY(_botRArrowExpandedY, num3));
			sequence.Join(_view.botRArrowImg.DOLocalRotate(new Vector3(0f, 0f, 0f), num3));
			sequence.OnComplete(() =>
			{
				_isBotRCollapsed = false;
				_botRTween = null;
				_botRKeepOriginalY.Clear();
				if (_botRLayoutGroup != null)
				{
					_botRLayoutGroup.enabled = true;
				}
				RefreshBotRManualLayout();
			});
		}
		else
		{
			foreach (GameObject botRHideObject4 in _botRHideObjects)
			{
				if (botRHideObject4.activeSelf)
				{
					sequence.Join(GetOrAddCanvasGroup(botRHideObject4).DOFade(0f, num3));
				}
			}
			foreach (GameObject botRKeepObject3 in _botRKeepObjects)
			{
				if (botRKeepObject3.activeSelf)
				{
					RectTransform cachedRect4 = GetCachedRect(botRKeepObject3);
					sequence.Join(cachedRect4.DOAnchorPosY(_botRKeepOriginalY[cachedRect4] - num, num3));
				}
			}
			sequence.Join(_botRArrowRect.DOAnchorPosY(endValue, num3));
			sequence.Join(_view.botRArrowImg.DOLocalRotate(new Vector3(0f, 0f, 180f), num3));
			sequence.OnComplete(() =>
			{
				_isBotRCollapsed = true;
				_botRTween = null;
				foreach (GameObject botRHideObject5 in _botRHideObjects)
				{
					botRHideObject5.SetActive(value: false);
					GetOrAddCanvasGroup(botRHideObject5).alpha = 1f;
				}
				if (_botRLayoutGroup != null)
				{
					_botRLayoutGroup.enabled = true;
				}
				RefreshBotRManualLayout();
			});
		}
		_botRTween = sequence;
	}

	private void RestoreBotRCollapseState()
	{
		bool flag = _botRTween != null;
		if (_botRTween != null)
		{
			_botRTween.Kill();
			_botRTween = null;
		}
		if (!_isBotRCollapsed && !flag)
		{
			return;
		}
		_isBotRCollapsed = false;
		foreach (GameObject botRHideObject in _botRHideObjects)
		{
			GetOrAddCanvasGroup(botRHideObject).alpha = 1f;
		}
		foreach (KeyValuePair<RectTransform, float> item in _botRKeepOriginalY)
		{
			item.Key.anchoredPosition = new Vector2(item.Key.anchoredPosition.x, item.Value);
		}
		_botRKeepOriginalY.Clear();
		if (_botRLayoutGroup != null)
		{
			_botRLayoutGroup.enabled = true;
		}
		_view.botRArrowImg.localEulerAngles = Vector3.zero;
		RefreshBotRManualLayout();
	}

	private void EnforceBotRCollapseState()
	{
		if (!_isBotRCollapsed || _botRHideObjects == null || !FocusModeUtil.isFocusModeActive || _currType != MainUIType.WorldMain)
		{
			return;
		}
		foreach (GameObject botRHideObject in _botRHideObjects)
		{
			botRHideObject.SetActive(value: false);
			GetOrAddCanvasGroup(botRHideObject).alpha = 1f;
		}
	}

	private void OnAssemblyVisibilityChanged(object obj)
	{
		UpdateBotRArrowPosition();
		if (_isBotRCollapsed)
		{
			RecalcBotRExpandedY();
		}
	}

	private void OnBountyInviteVisibilityChanged(object obj)
	{
		bool flag = default;
		int num;
		if (obj is bool)
		{
			flag = (bool)obj;
			num = 1;
		}
		else
		{
			num = 0;
		}
		bool bountyInviteVisible = (byte)((uint)num & (flag ? 1u : 0u)) != 0;
		_bountyInviteVisible = bountyInviteVisible;
		if (!(_bountyInviteRect == null))
		{
			UpdateBotRArrowPosition();
			if (_isBotRCollapsed)
			{
				RecalcBotRExpandedY();
			}
		}
	}

	private void RecalcBotRExpandedY()
	{
		float num = 0f;
		int num2 = 0;
		foreach (GameObject botRHideObject in _botRHideObjects)
		{
			num += GetCachedRect(botRHideObject).sizeDelta.y;
			num2++;
		}
		if (num2 > 0)
		{
			num += _botRSpacing * (float)num2;
		}
		_botRArrowExpandedY = _botRArrowRect.anchoredPosition.y + num;
		foreach (GameObject botRKeepObject in _botRKeepObjects)
		{
			if (botRKeepObject.activeInHierarchy)
			{
				RectTransform cachedRect = GetCachedRect(botRKeepObject);
				_botRKeepOriginalY[cachedRect] = cachedRect.anchoredPosition.y + num;
			}
		}
	}

	private void RefreshBotRManualLayout()
	{
		if (_botRLayoutGroup != null && _botRLayoutGroup.enabled)
		{
			LayoutRebuilder.ForceRebuildLayoutImmediate(_view.botRMask);
			UpdateBotRArrowPosition();
		}
		else
		{
			if (_botRAllObjects == null)
			{
				return;
			}
			float num = _botRPaddingBottom;
			foreach (GameObject botRAllObject in _botRAllObjects)
			{
				if (botRAllObject.activeSelf)
				{
					RectTransform cachedRect = GetCachedRect(botRAllObject);
					cachedRect.anchoredPosition = new Vector2(cachedRect.anchoredPosition.x, num);
					num += cachedRect.sizeDelta.y + _botRSpacing;
				}
			}
			UpdateBotRArrowPosition();
		}
	}

	private void RefreshWorldAreaState()
	{
		try
		{
			if (_view != null)
			{
				if (GameUtil.IsOutVillage())
				{
					_view.worldArea.SetActive(value: false);
				}
				else if (IsFuncUnlock(FunctionType.BigMap))
				{
					_view.worldUnlockGo.SetActive(value: false);
					_view.worldArea.SetActive(value: true);
				}
				else if (TBaseProxy<FunctionProxy>.instance.CanShowFunctionIcon(FunctionType.BigMap))
				{
					_view.worldUnlockGo.SetActive(value: true);
					_view.worldArea.SetActive(value: true);
				}
				else
				{
					_view.worldArea.SetActive(value: false);
				}
			}
		}
		catch (Exception ex)
		{
			Logger.Error("MainUIMediator Exception:" + ex.Message);
		}
	}

	private void RefreshEnergyShow()
	{
	}

	private void RefreshPlayerResource(object obj)
	{
		RefreshBuildRedPoint();
		RefreshShopRed();
	}

	private void RefreshBuildData(object obj = null)
	{
		RefreshBuildRedPoint();
	}

	private void OnMainBuildingUpgrade(object obj = null)
	{
		if (obj != null)
		{
			int value = (int)obj;
			if (PlatformFacade.instance.ShowTranslateRate && Settings.translation_rating_level_castle.Contains(value))
			{
				int translation_rating_time = Settings.translation_rating_time;
				GameUtil.PlayerPrefsSetString("RateTranslationEndTime", (ClientConfig.serverTime + translation_rating_time).ToString());
				ApplicationFacade.instance.SendNotification("show_rate_translation_panel");
				BIManager.SendToBI("LIKENESS_SHOW");
			}
			else if (Settings.rateme_olduser_trig_castle.Contains(value))
			{
				GameUtil.TryShowRateMeView(RateMeType.CastleUp, "TOP_HEROES_RATE_ME_ON_CASTLE_UP", supportOldUsers: true);
			}
		}
	}

	private void UpdateBuildingQueue(object obj)
	{
		RefreshBuildBtn();
		RefreshBuildRedPoint();
		RefreshWorldAreaState();
		RefreshEnergyShow();
		EnforceBotRCollapseState();
	}

	private void RefreshVillageExpand(object obj)
	{
		RefreshBuildBtn();
		RefreshBuildRedPoint();
	}

	public void RefreshBuildBtn()
	{
		if (_view != null)
		{
			if (TBaseProxy<BuildingProxy>.instance.IsUnLockVillageExpanedAreaById(CitySettings.Building_center_show) && TBaseProxy<PlayerInfoProxy>.instance.IsUseAbTestB(EABTestKey.PalaceOfKings, 2))
			{
				_ = !GameUtil.IsInWorldMap();
			}
			else
				_ = 0;
			int num = TBaseProxy<BuildingProxy>.instance.GetBuildingCityQueueList(PsBuildingQueueType.Normal, PsBuildingQueueWorkType.Building, PsBuildingQueueStatus.Work)?.Count ?? 0;
			int num2 = TBaseProxy<BuildingProxy>.instance.GetBuildingCityAllQueueListByType()?.Count ?? 1;
			if (_view.buildQueuesInfoTxt != null)
			{
				_view.buildQueuesInfoTxt.text = $"{num}/{num2}";
			}
			_view?.buildArea?.SetActive(value: false);
		}
	}

	private void OnBuildClick()
	{
		DiyBuildUtil.OpenDecorateMainView();
	}

	public void RefreshBuildRedPoint(object obj = null)
	{
		_view?.buildRedPointObj?.SetActive(TBaseProxy<BuildingProxy>.instance.IsRedPointForVillagerHall());
	}

	public void RefreshMapRed(object obj = null)
	{
		_view.mapRed.SetActive(TBaseProxy<MapCompletionProxy>.instance.CheckHasRed());
	}

	private void SetElementsActive(bool value)
	{
		bool flag = WorldMapProxy.IsSelfWorld() || WorldMapProxy.IsKvkMap();
		_view.allianceArea.SetActive((value & flag) && TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.Alliance));
		SetHeroAreaShow(value & flag);
		_view.MailArea.SetActive(value && TBaseProxy<FunctionProxy>.instance.IsFuncUnlock(FunctionType.Mail));
		bool flag2 = !FocusModeUtil.IsItemShown(FocusModeItemType.MailBagHero) && _isBotRCollapsed;
		_view.assemblyArea.SetActive(value && !flag && !TBaseProxy<PubgProxy>.instance.isInPubgMap && WorldMapProxy.mapType != WorldMapType.legend && !flag2);
		EnforceBotRCollapseState();
	}

	private void SetHeroAreaShow(bool flag)
	{
		_view.heroarea.SetActive(flag);
		_view.bagGo.SetActive(flag);
		EnforceBotRCollapseState();
	}

	private void CheckExpandStateWhenLodChange(object data)
	{
		ApplicationFacade.instance.SendNotification("CLEAR_EDGE_BUBBLE_DATA");
		if (!(data is WorldMapLodChangeVO worldMapLodChangeVO))
		{
			return;
		}
		if (worldMapLodChangeVO.isEnter && worldMapLodChangeVO.prevLod < 0)
		{
			SetElementsActive(value: true);
			return;
		}
		bool isEnter = worldMapLodChangeVO.isEnter;
		int targetLod = worldMapLodChangeVO.targetLod;
		if (isEnter && targetLod == 0)
		{
			SetElementsActive(value: true);
			RefreshCollapseArrowVisible();
			_view.SetMainUIExpandState(isExpandState: true);
			TryPlayResourceRollAnim();
		}
		else if (!isEnter && targetLod == 0)
		{
			if (_botRTween != null)
			{
				_botRTween.Kill();
				_botRTween = null;
			}
			SetElementsActive(value: false);
			_view.SetMainUIExpandState(isExpandState: false);
			GlobalScheduler.RemoveLimitUpdator(ref dealyResourceRollAnim);
		}
	}

	private void OnUpdateModRed(object data = null)
	{
		_view.imgBtnModRed.SetActive(TBaseProxy<ModProxy>.instance.IsSelfMod() && TBaseProxy<ChatProxy>.instance.IsShowModRed());
	}

	private void OnStartLoadingPanelHide(object data)
	{
		GlobalScheduler.CallOnceFrame(2, (int a, object b, UpdateTimeInfo c) =>
		{
			ChatRendererInitUtils.InitPreloadItems();
			ChatUtils.LoadTMPSprite();
			ChatUtils.preLoadGifEmoji();
			ChatSendPicUtils.InitPicTextureDownloader();
			if (!SubpackageSystem.Instance().IsStopPreloadResource())
			{
				PreloadUtils.PreloadAfterLoading();
				if (!ShopUtils.isShopUiPreloaded)
				{
					GlobalScheduler.RunYieldProcedure(ShopUtils.PreloadShopUI());
				}
			}
			PreloadUtils.ReleaseMapData();
		});
		TBaseProxy<WorldMapGvgProxy>.instance.CheckShowBackConfirmView();
		TBaseProxy<PubgProxy>.instance.CheckShowActivityQuickTips();
		CheckIsSelfCityBeFly();
		CheckShowCrossServerTip();
		PlatformFacade.instance.CheckPushIdState();
		TBaseProxy<SeasonStormProxy>.instance.ShowFX();
		AddMaskPopupMultiAction._preloadServerLog = ClientConfig.IsPreLoadServer();
		AbstractPopupView.SyncChildCanvasWithVisibility = Settings.child_canvas_close;
	}

	private void ReceiveSelfCityBeFlyMessgae(object obj)
	{
		CheckIsSelfCityBeFly();
	}

	private void CheckIsSelfCityBeFly()
	{
		if (!SceneScheduler._loadingPanelShowFinish || TBaseProxy<PlayerInfoProxy>.instance.playerFightLoginReportVo != null || !GameUtil.IsInHomeMap() || string.IsNullOrEmpty(TBaseProxy<PlayerInfoProxy>.instance?.cityBeFlyReason))
		{
			return;
		}
		string content = Language.GetContent("ui_tips_title");
		string content2 = Language.GetContent("map_vllage_destroy_2");
		ConfirmView.CreateAndShow(content, content2, (ConfirmView _alertView) =>
		{
			if (_alertView != null)
			{
				_alertView.closeHandler += (int code, ConfirmView view, object data) =>
				{
					TBaseProxy<PlayerInfoProxy>.instance.NotifyServerPlayerConfirmFlyCityMsg();
				};
			}
		});
	}

	private void CheckShowCrossServerTip()
	{
		if (CrossServerUtils.IsCrossServerState() && !CrossServerUtils.hadShowCrossTip)
		{
			GameUtil.ShowTips("cross_success", TBaseProxy<PlayerInfoProxy>.instance.self.curServerId.ToString());
			CrossServerUtils.hadShowCrossTip = true;
		}
	}

	private void OnShowGvgSettlePanel(object obj)
	{
		if (obj is GcMatchBattle5v5SettleInfo gcMatchBattle5v5SettleInfo)
		{
			PsBattle5V5CampSettleInfo psBattle5V5CampSettleInfo = null;
			PsBattle5V5CampSettleInfo psBattle5V5CampSettleInfo2 = null;
			if (TBaseProxy<WorldMapGvgProxy>.instance.selfFaction == PsGvgFaction.RED)
			{
				psBattle5V5CampSettleInfo = gcMatchBattle5v5SettleInfo.Settle.RedTeam;
				psBattle5V5CampSettleInfo2 = gcMatchBattle5v5SettleInfo.Settle.BlueTeam;
			}
			else
			{
				psBattle5V5CampSettleInfo = gcMatchBattle5v5SettleInfo.Settle.BlueTeam;
				psBattle5V5CampSettleInfo2 = gcMatchBattle5v5SettleInfo.Settle.RedTeam;
			}
			WorldMap5v5SettleVo worldMap5v5SettleVo = new WorldMap5v5SettleVo();
			worldMap5v5SettleVo.UpdateData(gcMatchBattle5v5SettleInfo.Settle.Mvp, gcMatchBattle5v5SettleInfo.Settle.SelfInfo, psBattle5V5CampSettleInfo, psBattle5V5CampSettleInfo2);
			worldMap5v5SettleVo.newRankScore = Mathf.Max(0, gcMatchBattle5v5SettleInfo.OldRankScore + gcMatchBattle5v5SettleInfo.AddRankScore);
			worldMap5v5SettleVo.addRankScore = gcMatchBattle5v5SettleInfo.AddRankScore;
			ApplicationFacade.instance.SendNotification("show_gvg_settle_panel", worldMap5v5SettleVo);
		}
	}

	private void OnCrossServerViewStateChange(object data)
	{
		_view?.functionActivity?.SetActive(ShopUtils.CheckPlatformShowActivity() && !isCrossViewing);
		bool active = _currType != MainUIType.Normal && (!isCrossViewing || CanShowTeamSLGInCrossView()) && !TBaseProxy<PubgProxy>.instance.isInPubgMap;
		_view?.teamSLG?.SetActive(active);
		_view?.bot?.SetActive(!isCrossViewing);
		_view?.buffAnchor?.gameObject.SetActive(!isCrossViewing);
	}

	private void OnShowAdventureTeamPanel(object obj)
	{
		if (IsShowTeamBtn())
		{
			OnTeamClick();
		}
		else
		{
			GameUtil.ShowTips("UI_Team_016");
		}
	}

	private void UpdateModShow(object data = null)
	{
		_view.btnMod.gameObject.SetActive(TBaseProxy<ModProxy>.instance.IsSelfMod());
	}

	private void RefreshShopRed(object obj = null)
	{
		bool active = false;
		List<PsRoleShopInfo> allShopInfo = TBaseProxy<ShopProxy>.instance.GetAllShopInfo();
		if (allShopInfo != null)
		{
			for (int i = 0; i < allShopInfo.Count; i++)
			{
				if (TBaseProxy<ShopProxy>.instance.IsShowRed(allShopInfo[i].Type))
				{
					active = true;
					break;
				}
			}
		}
		_view.entraShopRed.SetActive(active);
	}

	private void UpdateUIByBountyLv(object obj = null)
	{
		if (!TBaseProxy<SwitchProxy>.instance.IsContainSwitchName("bounty_main_ui"))
		{
			return;
		}
		foreach (KeyValuePair<string, BountyWorldUiShowMeta> item in BountyWorldUiShowMeta.type2PathToLv)
		{
			bool flag = true;
			Transform transform = _view.rectTransform.Find(item.Key);
			int bounty_lv = item.Value.bounty_lv;
			if (GameUtil.IsInWorldMap())
			{
				flag = TBaseProxy<BountyProxy>.instance.bountyLv >= bounty_lv;
			}
			if (transform != null)
			{
				Vector3 localScale = (flag ? Vector3.one : Vector3.zero);
				transform.localScale = localScale;
			}
		}
		LayoutRebuilder.ForceRebuildLayoutImmediate(_view.activityRect);
		RefreshBotRManualLayout();
	}

	private void ShowEffectBg()
	{
		if (TBaseProxy<SwitchProxy>.instance.IsContainSwitchName("effect_festival"))
		{
			if (effectBgObj == null)
			{
				_effectBgRequest = ResourceFacade.instance.LoadPrefabAsync("UI/MainUI/MainUIEffectBg");
				IAsyncResourceRequest effectBgRequest = _effectBgRequest;
				effectBgRequest.callback = (Action<IAsyncResourceRequest>)Delegate.Combine(effectBgRequest.callback, new Action<IAsyncResourceRequest>(OnLoadEffect));
			}
			else
			{
				int buildingLevel = TBaseProxy<BuildingProxy>.instance.GetBuildingLevel(117);
				effectBgObj.SetActive(_currType == MainUIType.Normal && buildingLevel >= Settings.snow_effect_level && !GameUtil.IsOutVillage());
			}
		}
	}

	private void OnLoadEffect(IAsyncResourceRequest request)
	{
		effectBgObj = request?.asset as GameObject;
		if (effectBgObj != null)
		{
			int buildingLevel = TBaseProxy<BuildingProxy>.instance.GetBuildingLevel(117);
			effectBgObj.SetActive(_currType == MainUIType.Normal && buildingLevel >= Settings.snow_effect_level && !GameUtil.IsOutVillage());
			effectBgObj.transform.SetParent(_view.gameObject.transform);
			effectBgObj.transform.SetSiblingIndex(0);
		}
		IAsyncResourceRequest effectBgRequest = _effectBgRequest;
		effectBgRequest.callback = (Action<IAsyncResourceRequest>)Delegate.Remove(effectBgRequest.callback, new Action<IAsyncResourceRequest>(OnLoadEffect));
		_effectBgRequest.Dispose();
		_effectBgRequest = null;
	}

	private bool IsNewAdventureUserFirstEnterHome()
	{
		if (_currType != MainUIType.Normal)
		{
			return false;
		}
		if (TBaseProxy<NewGuideProxy>.instance.EnterHomeCount++ > 0)
		{
			return false;
		}
		if (TBaseProxy<PlayerInfoProxy>.instance.isOpenBuildMode() && GameUtil.IsInCity())
		{
			return false;
		}
		if (TBaseProxy<TaskProxy>.instance.curTaskId == 1 && !TBaseProxy<TaskProxy>.instance.TaskProgress())
		{
			return true;
		}
		return false;
	}

	private void OnGvgMainUIShow(object data)
	{
		gvgTeamSlgAnchor = data as RectTransform;
		if (!(gvgTeamSlgAnchor == null))
		{
			UpdateGvgPlaceholder();
		}
	}

	private void UpdateGvgPlaceholder()
	{
		if (_view != null && !(_view.gvgPlaceholder == null) && !(gvgTeamSlgAnchor == null))
		{
			float f = _view.gvgPlaceholder.transform.parent.InverseTransformPoint(gvgTeamSlgAnchor.position).y - _view.gvgPlaceholder.transform.localPosition.y;
			_view.gvgPlaceholder.preferredHeight = Mathf.Abs(f) - 10f;
			if (TBaseProxy<WorldMapGvgProxy>.instance.isInGvgMap)
			{
				_view.teamSLG.gameObject.SetActive(!TBaseProxy<BattlefieldObserverProxy>.instance.IsObserverMode);
			}
		}
	}

	public void StartAdventure(object obj = null)
	{
		if (obj != null)
		{
			bool flag = (bool)obj;
			if (TBaseProxy<AdventureProxy>.instance.HasAttackInfo())
			{
				flag = false;
			}
			if (flag)
			{
				bool active = (isPlayingAdventureSuccess = TBaseProxy<AdventureProxy>.instance.IsAdventureFinish(HomeMapFacade.instance.curInstance));
				_view.finishState.SetActive(active);
				isStartAdventure = true;
				startAdventureTime = ClientConfig.serverTime;
				_view.cutDownBg.SetActive(value: true);
			}
			else
			{
				_view.cutDownBg.SetActive(value: false);
				isStartAdventure = false;
				_view.cutDown.text = "";
			}
		}
		RefreshMapGo();
	}

	public void RefreshMapGo()
	{
		bool flag = HomeMapFacade.instance.GetCurMapType() != MapType.MainMap;
		_view.top.gameObject.SetActive(!flag);
		_view.bot.gameObject.SetActive(!flag && !isCrossViewing);
		_view.mid.SetActive(!flag);
		_view.functionActivity.SetActive(!flag && ShopUtils.CheckPlatformShowActivity() && !isCrossViewing);
		_view.functionBotL.SetActive(!flag);
		_view.dungeonMainUI.SetActive(flag);
		if (flag)
		{
			ShowDungeonMainUI();
		}
	}
}
