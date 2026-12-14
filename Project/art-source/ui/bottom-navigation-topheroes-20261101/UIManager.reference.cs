using System;
using System.Collections.Generic;
using FibMatrix;
using Host;
using Host_UnityEngine;
using Host_UnityEngine.UI;

public class UIManager : SingletonClass<UIManager>
{
	private static bool _enableActiveShowHideUI;

	private UGUILayerComponent _effectLayerComponent;

	private UGUILayerComponent _guideLayerComponent;

	private UGUILayerComponent _popLayerComponent;

	private UGUILayerComponent _uiLayerComponent;

	private UGUILayerComponent _sceneLayerComponent;

	private UGUILayerComponent _topLayerComponent;

	private GameObject _notchNode;

	private GameObject _zoomNode;

	private UIButton _zoomInBtn;

	private UIButton _zoomOutBtn;

	private Slider _zoomSlider;

	private GameObject _uiCache;

	public const string CENTER_VIEW_MIN_VER = "1.15.6";

	private UIClickEffectManager _clickEffectManager;

	private ScreenAdapter _screenAdapter;

	private const float UI_CAMERA_NEAR_CLIP_PLANE = -500f;

	private const float UI_CAMERA_FAR_CLIP_PLANE = 200f;

	private Dictionary<string, GameObject> _preloadCache = new Dictionary<string, GameObject>();

	private static int _mainUIVisibleCount = 0;

	private static int _sceneUIVisibleCount = 0;

	private static int _mainCameraVisibleCount = 0;

	public static string BLUR_FRAME_BUFFER_RID = "BlurFrameBuffer";

	private BlurFrameBuffer _blurFrameBuffer;

	private ResourceReleaseFacade.ResourceToken _blurFrameBufferToken;

	private List<Canvas> _blurBlackList = new List<Canvas>();

	private List<Canvas> _blurWhiteList = new List<Canvas>();

	public bool CenterViewEnabled => _screenAdapter?.CenterViewEnabled ?? false;

	public UIButton zoomInBtn => _zoomInBtn;

	public UIButton zoomOutBtn => _zoomOutBtn;

	public Slider zoomSlider => _zoomSlider;

	public bool ScreenChangeAutoRestart
	{
		get
		{
			if (_screenAdapter == null)
			{
				return false;
			}
			return _screenAdapter.ScreenChangeAutoRestart;
		}
		set
		{
			if (_screenAdapter != null)
			{
				_screenAdapter.ScreenChangeAutoRestart = value;
			}
		}
	}

	public HashSet<BaseUIMediator> loadingView { get; private set; }

	public bool hasLoadingView
	{
		get
		{
			if (loadingView != null)
			{
				return loadingView.Count > 0;
			}
			return false;
		}
	}

	public static bool mainUIVisible => _mainUIVisibleCount == 0;

	public static int sceneUIVisibleCount => _sceneUIVisibleCount;

	public List<Canvas> blurWhiteList => _blurWhiteList;

	public static void SetActiveShowHideUI(bool enableActiveShowHideUI)
	{
		_enableActiveShowHideUI = enableActiveShowHideUI;
	}

	public static void SetMonoVisibleEvent(MonoVisibleEventListener src, Action<GameObject> onEnable, Action<GameObject> onDisable)
	{
		if (!(src == null))
		{
			if (_enableActiveShowHideUI)
			{
				src.start = (Action<GameObject>)Delegate.Combine(src.start, onEnable);
				src.onDestroy = (Action<GameObject>)Delegate.Combine(src.onDestroy, onDisable);
			}
			else
			{
				src.onEnable = (Action<GameObject>)Delegate.Combine(src.onEnable, onEnable);
				src.onDisable = (Action<GameObject>)Delegate.Combine(src.onDisable, onDisable);
			}
		}
	}

	public static void ClearMonoVisibleEvent(ref MonoVisibleEventListener src, Action<GameObject> onEnable, Action<GameObject> onDisable)
	{
		if (!(src == null))
		{
			if (_enableActiveShowHideUI)
			{
				MonoVisibleEventListener obj = src;
				obj.start = (Action<GameObject>)Delegate.Remove(obj.start, onEnable);
				MonoVisibleEventListener obj2 = src;
				obj2.onDestroy = (Action<GameObject>)Delegate.Remove(obj2.onDestroy, onDisable);
			}
			else
			{
				MonoVisibleEventListener obj3 = src;
				obj3.onEnable = (Action<GameObject>)Delegate.Remove(obj3.onEnable, onEnable);
				MonoVisibleEventListener obj4 = src;
				obj4.onDisable = (Action<GameObject>)Delegate.Remove(obj4.onDisable, onDisable);
			}
			src = null;
		}
	}

	public void Configure(GameObject uiManagerGo, bool enableCenterView = false)
	{
		ScriptViewSkin scriptViewSkin = (uiManagerGo ? uiManagerGo.GetComponent<ScriptViewSkin>() : null);
		if ((bool)scriptViewSkin)
		{
			RectTransform root = scriptViewSkin.GetSingleProperty("uiRoot") as RectTransform;
			_effectLayerComponent = scriptViewSkin.GetSingleProperty("effectLayer") as UGUILayerComponent;
			_guideLayerComponent = scriptViewSkin.GetSingleProperty("guideLayer") as UGUILayerComponent;
			_popLayerComponent = scriptViewSkin.GetSingleProperty("popLayer") as UGUILayerComponent;
			_uiLayerComponent = scriptViewSkin.GetSingleProperty("uiLayer") as UGUILayerComponent;
			_sceneLayerComponent = scriptViewSkin.GetSingleProperty("sceneLayer") as UGUILayerComponent;
			_topLayerComponent = scriptViewSkin.GetSingleProperty("topLayer") as UGUILayerComponent;
			Camera camera = scriptViewSkin.GetSingleProperty("uiCamera") as Camera;
			_notchNode = scriptViewSkin.GetSingleProperty("notchNode") as GameObject;
			_uiCache = scriptViewSkin.GetSingleProperty("uiCache") as GameObject;
			_zoomNode = scriptViewSkin.GetSingleProperty("zoomNode") as GameObject;
			_zoomInBtn = scriptViewSkin.GetSingleProperty("zoomInBtn") as UIButton;
			_zoomOutBtn = scriptViewSkin.GetSingleProperty("zoomOutBtn") as UIButton;
			_zoomSlider = scriptViewSkin.GetSingleProperty("zoomSlider") as Slider;
			if (_zoomNode != null && _zoomInBtn != null && _zoomOutBtn != null)
			{
				_zoomNode.SetActive(value: false);
			}
			GameObject sideNode = scriptViewSkin.GetSingleProperty("sideNode") as GameObject;
			_notchNode?.SetActive(value: false);
			UIContainer.Initialize(root, _effectLayerComponent.rect, _guideLayerComponent.rect, _popLayerComponent.rect, _uiLayerComponent.rect, _topLayerComponent.rect, _sceneLayerComponent.rect, camera, _uiCache);
			ApplyUICameraClipPlane(camera);
			SetLayerOrder(_sceneLayerComponent, 0);
			SetLayerOrder(_uiLayerComponent, 2000);
			SetLayerOrder(_effectLayerComponent, 4000);
			SetLayerOrder(_guideLayerComponent, 6000);
			SetLayerOrder(_popLayerComponent, 8000);
			SetLayerOrder(_topLayerComponent, 10000);
			ResetBlurCanvas();
			if (_clickEffectManager == null)
			{
				_clickEffectManager = new UIClickEffectManager();
				_clickEffectManager.Initialize();
			}
			if (_screenAdapter == null)
			{
				_screenAdapter = new ScreenAdapter();
			}
			_screenAdapter.Initialize(enableCenterView, sideNode);
		}
	}

	private void ApplyUICameraClipPlane(Camera uiCamera)
	{
		if (uiCamera == null)
		{
			Logger.Error("[UIManager] UICamera 为空，跳过裁剪面设置");
			return;
		}
		uiCamera.nearClipPlane = -500f;
		uiCamera.farClipPlane = 200f;
	}

	public void HideClickEff()
	{
		_clickEffectManager.HideClickEff();
	}

	public void EnableClickEffect(bool enable)
	{
		_clickEffectManager.EnableClickEffect(enable);
	}

	private void SetLayerOrder(UGUILayerComponent layer, int order)
	{
		Canvas component = layer.GetComponent<Canvas>();
		component.overrideSorting = true;
		component.sortingOrder = order;
	}

	public void AddLoadingView(BaseUIMediator view)
	{
		if (loadingView == null)
		{
			loadingView = new HashSet<BaseUIMediator>();
		}
		loadingView.Add(view);
	}

	public void RemoveLoadingView(BaseUIMediator view)
	{
		loadingView?.Remove(view);
	}

	public void PreloadUI(string path)
	{
		if (_preloadCache.ContainsKey(path))
		{
			return;
		}
		SyncLoadUtil.LoadPrefab(path, (GameObject goRes) =>
		{
			if (goRes != null)
			{
				goRes.SetActive(value: false);
				goRes.SetParent(_uiCache);
				_preloadCache[path] = goRes;
				if (Language.IsArabicAutoMirrorOpen())
				{
					ArabicMirror.MirrorEntry(isApplyAutoMirror: true, isNoLuaControl: true, isInnerMirror: true, isProcessRootAnchorAndPivot: true, goRes);
				}
			}
		}, null);
	}

	public bool IsUIPreloaded(string path, out GameObject go)
	{
		go = null;
		if (_preloadCache.ContainsKey(path))
		{
			GameObject gameObject = _preloadCache[path];
			if ((bool)gameObject)
			{
				go = gameObject;
				return true;
			}
			_preloadCache.Remove(path);
		}
		return false;
	}

	public static void AddLayerChild(RectTransform uilayer, GameObject child, bool autoAnchor = true)
	{
		if (uilayer == null)
		{
			Logger.Warning("Add AddLayerChild Fail: uilayer == null");
			return;
		}
		if (child == null)
		{
			Logger.Warning("Add AddLayerChild Fail: child == null");
			return;
		}
		child.SetParent(uilayer);
		child.SetLocalRotation(Quaternion.identity);
		child.SetLocalScale(Vector3.one);
		child.SetLocalPosition(Vector3.one);
		if (autoAnchor)
		{
			RectTransform component = child.GetComponent<RectTransform>();
			if (component != null)
			{
				component.anchorMin = Vector2.zero;
				component.anchorMax = Vector2.one;
				component.offsetMax = Vector2.zero;
				component.offsetMin = Vector2.zero;
			}
		}
	}

	public void SetNotchActive(bool active = true)
	{
		_notchNode?.SetActive(active && _mainUIVisibleCount > 0);
	}

	public void SetZoomBtnActive(bool active = true)
	{
		_zoomNode?.SetActive(active);
	}

	public static void ShowMainUI()
	{
		_mainUIVisibleCount--;
		if (_mainUIVisibleCount < 0)
		{
			Logger.Info($"ShowMainUI Count can not < 0 ({_mainUIVisibleCount})", null, LogTargetType.Runtime | LogTargetType.Network);
			_mainUIVisibleCount = 0;
		}
		if (_mainUIVisibleCount <= 0)
		{
			SingletonClass<UIManager>.Instance._uiLayerComponent.SetLayerVisible(visible: true, isMainUI: true);
			SingletonClass<UIManager>.Instance.SetNotchActive();
			ApplicationFacade.instance.SendNotification("__after_main_ui_show");
		}
	}

	public static void HideMainUI()
	{
		if (_mainUIVisibleCount < 0)
		{
			_mainUIVisibleCount = 0;
		}
		if (_mainUIVisibleCount == 0)
		{
			_mainUIVisibleCount++;
			SingletonClass<UIManager>.Instance._uiLayerComponent.SetLayerVisible(visible: false, isMainUI: true);
			SingletonClass<UIManager>.Instance.SetNotchActive();
			ApplicationFacade.instance.SendNotification("on_hide_ui_layer");
		}
		else
		{
			_mainUIVisibleCount++;
		}
	}

	public static void FadeUILayer(RectTransform uilayer, bool fade)
	{
		CanvasGroup canvasGroup = uilayer.gameObject.GetComponent<CanvasGroup>();
		if (canvasGroup == null)
		{
			canvasGroup = uilayer.gameObject.AddComponent<CanvasGroup>();
		}
		canvasGroup.alpha = ((!fade) ? 1 : 0);
	}

	public static void ShowSceneUI()
	{
		_sceneUIVisibleCount--;
		if (_sceneUIVisibleCount == 0)
		{
			SingletonClass<UIManager>.Instance._sceneLayerComponent.SetLayerVisible(visible: true);
		}
	}

	public static void HideSceneUI()
	{
		if (_sceneUIVisibleCount == 0)
		{
			SingletonClass<UIManager>.Instance._sceneLayerComponent.SetLayerVisible(visible: false);
		}
		_sceneUIVisibleCount++;
	}

	public static void ForceShowSceneUI()
	{
		SingletonClass<UIManager>.Instance._sceneLayerComponent.SetLayerVisible(visible: true);
	}

	public static void RefreshSceneUIShowByVisibleCount()
	{
		if (_sceneUIVisibleCount == 0)
		{
			SingletonClass<UIManager>.Instance._sceneLayerComponent.SetLayerVisible(visible: true);
		}
		else if (_sceneUIVisibleCount > 0)
		{
			SingletonClass<UIManager>.Instance._sceneLayerComponent.SetLayerVisible(visible: false);
		}
		else
		{
			Logger.Error("RefreshShowSceneUIByVisibleCount _sceneUIVisibleCount can not < 0");
		}
	}

	public bool IsShowUILayerView(string prefabName)
	{
		Transform transform = _uiLayerComponent.rect.Find(prefabName);
		if (transform != null)
		{
			return transform.gameObject.activeSelf;
		}
		return false;
	}

	public static void ShowMainCamera()
	{
		_mainCameraVisibleCount--;
		if (_mainCameraVisibleCount < 0)
		{
			Logger.Info($"ShowMainCamera Count can not < 0 ({_mainCameraVisibleCount})", null, LogTargetType.Runtime | LogTargetType.Network);
			_mainCameraVisibleCount = 0;
		}
		else if (_mainCameraVisibleCount == 0)
		{
			UIContainer.mainCamera.enabled = true;
			if (UIContainer.uiCamera.clearFlags != CameraClearFlags.Depth)
			{
				UIContainer.uiCamera.clearFlags = CameraClearFlags.Depth;
			}
		}
	}

	public static void HideMainCamera()
	{
		if (_mainCameraVisibleCount == 0)
		{
			UIContainer.mainCamera.enabled = false;
			if (UIContainer.uiCamera.clearFlags != CameraClearFlags.Color)
			{
				UIContainer.uiCamera.clearFlags = CameraClearFlags.Color;
				UIContainer.uiCamera.backgroundColor = Color.black;
			}
		}
		_mainCameraVisibleCount++;
	}

	public static void ForceShowMainCamera()
	{
		UIContainer.mainCamera.enabled = true;
		if (UIContainer.uiCamera.clearFlags != CameraClearFlags.Depth)
		{
			UIContainer.uiCamera.clearFlags = CameraClearFlags.Depth;
		}
	}

	public static void ForceShowMainUI()
	{
		_mainUIVisibleCount = 0;
		SingletonClass<UIManager>.Instance._uiLayerComponent.SetLayerVisible(visible: true, isMainUI: true);
		SingletonClass<UIManager>.Instance.SetNotchActive();
	}

	public static void RefreshMainCameraStateByVisibleCount()
	{
		if (_mainCameraVisibleCount == 0)
		{
			UIContainer.mainCamera.enabled = true;
			if (UIContainer.uiCamera.clearFlags != CameraClearFlags.Depth)
			{
				UIContainer.uiCamera.clearFlags = CameraClearFlags.Depth;
			}
		}
		else if (_mainCameraVisibleCount > 0)
		{
			UIContainer.mainCamera.enabled = false;
			if (UIContainer.uiCamera.clearFlags != CameraClearFlags.Color)
			{
				UIContainer.uiCamera.clearFlags = CameraClearFlags.Color;
				UIContainer.uiCamera.backgroundColor = Color.black;
			}
		}
	}

	public static void Reset()
	{
		_sceneUIVisibleCount = 0;
		_mainUIVisibleCount = 0;
		SingletonClass<UIManager>.Instance._sceneLayerComponent.SetLayerVisible(visible: true);
		SingletonClass<UIManager>.Instance._popLayerComponent.SetLayerVisible(visible: true);
		SingletonClass<UIManager>.Instance._effectLayerComponent.gameObject.SetActive(value: true);
	}

	public void SetBlurMaskCanvasHide(bool hide)
	{
		RectTransform rect = _popLayerComponent.rect;
		for (int i = 0; i < rect.childCount; i++)
		{
			Transform child = rect.GetChild(i);
			if (!(child != null))
			{
				continue;
			}
			string name = child.gameObject.name;
			if (name.StartsWith("BlurMaskPanel") || name.StartsWith("MaskPanel"))
			{
				Canvas component = child.GetComponent<Canvas>();
				if (component != null && component.sortingOrder != 0)
				{
					component.enabled = !hide;
				}
			}
		}
	}

	public void SetNoBlur(Canvas canvas)
	{
		if (!_blurBlackList.Contains(canvas))
		{
			_blurBlackList.Add(canvas);
		}
	}

	public void SetOnlyBlur(Canvas canvas)
	{
		if (!_blurWhiteList.Contains(canvas))
		{
			_blurWhiteList.Add(canvas);
		}
	}

	public void ClearOnlyBlur()
	{
		_blurWhiteList.Clear();
	}

	public void HideNoBlurCanvas()
	{
		for (int i = 0; i < _blurBlackList.Count; i++)
		{
			_blurBlackList[i].enabled = false;
		}
	}

	public void ResetBlurCanvas()
	{
		for (int i = 0; i < _blurBlackList.Count; i++)
		{
			_blurBlackList[i].enabled = true;
		}
		_blurBlackList.Clear();
	}

	public void ShowNoBlurCanvas()
	{
		for (int i = 0; i < _blurBlackList.Count; i++)
		{
			_blurBlackList[i].enabled = true;
		}
	}

	public BlurFrameBuffer AcquireBlurBack()
	{
		if (_blurFrameBufferToken != null)
		{
			_blurFrameBuffer = ResourceReleaseFacade.instance.Acquire(_blurFrameBufferToken) as BlurFrameBuffer;
			_blurFrameBufferToken = null;
		}
		else if (_blurFrameBuffer == null)
		{
			_blurFrameBuffer = new BlurFrameBuffer();
			_blurFrameBuffer.Load();
		}
		return _blurFrameBuffer;
	}

	public void DisposeBlurBack()
	{
		if (_blurFrameBuffer != null)
		{
			_blurFrameBuffer.ClearCallback();
			_blurFrameBuffer.ClearCache();
			if (ResourceReleaseFacade.instance.HasToken(_blurFrameBufferToken))
			{
				ResourceReleaseFacade.instance.Acquire(_blurFrameBufferToken);
			}
			_blurFrameBufferToken = ResourceReleaseFacade.instance.Recycle(_blurFrameBuffer, ReleaseBlurBackBuffer);
			_blurFrameBuffer = null;
		}
	}

	private void ReleaseBlurBackBuffer(IResourceUnit unit, ResourceReleaseFacade.ResourceToken token)
	{
		(unit as BlurFrameBuffer)?.Dispose();
		_blurFrameBufferToken = null;
	}

	public void CleanBlurBackBuffer()
	{
		if (_blurFrameBuffer != null)
		{
			_blurFrameBuffer?.Dispose();
		}
		_blurFrameBufferToken = null;
		_blurFrameBuffer = null;
	}

	public static void CleanBlurBackBufferOnReset()
	{
		try
		{
			if (SingletonClass<UIManager>.Instance != null)
			{
				SingletonClass<UIManager>.Instance.CleanBlurBackBuffer();
			}
		}
		catch (Exception arg)
		{
			Logger.Error($"[UIManager] CleanBlurBackBufferOnReset failed: {arg}");
		}
	}

	public static void SetBlurMaskCanvasHide(bool hide, GameObject targetUI = null)
	{
		Transform transform = UIContainer.popLayer.transform;
		for (int i = 0; i < transform.childCount; i++)
		{
			Transform child = transform.GetChild(i);
			if (!(child != null))
			{
				continue;
			}
			string name = child.gameObject.name;
			if (name.StartsWith("BlurMaskPanel") || name.StartsWith("MaskPanel"))
			{
				Canvas component = child.GetComponent<Canvas>();
				if (component != null && component.sortingOrder != 0)
				{
					component.enabled = !hide;
				}
			}
		}
		Canvas canvas = ((targetUI != null) ? targetUI.GetComponent<Canvas>() : null);
		if (canvas != null)
		{
			if (hide)
			{
				SingletonClass<UIManager>.Instance.SetOnlyBlur(canvas);
			}
			else
			{
				SingletonClass<UIManager>.Instance.ClearOnlyBlur();
			}
		}
	}

	public static void SetBlurMaskCanvasHideForce(bool hide)
	{
		Transform transform = UIContainer.popLayer.transform;
		for (int i = 0; i < transform.childCount; i++)
		{
			Transform child = transform.GetChild(i);
			if (!(child != null))
			{
				continue;
			}
			string name = child.gameObject.name;
			if (name.StartsWith("BlurMaskPanel") || name.StartsWith("MaskPanel"))
			{
				Canvas component = child.GetComponent<Canvas>();
				if (component != null)
				{
					component.enabled = !hide;
				}
			}
		}
	}

	public static void SetEffectLayerHide(bool b)
	{
		SingletonClass<UIManager>.Instance._effectLayerComponent.gameObject.SetActive(!b);
	}
}
