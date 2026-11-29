using System;
using FibMatrix;
using Host;
using Host_UnityEngine;

public class ScreenAdapter
{
	public static Action ResetGameHandler;

	private const float SCREEN_RATIO_MIN = 1.55f;

	private const int REFERENCE_HEIGHT = 1334;

	private const int REFERENCE_WIDTH = 750;

	private Resolution _currentResolution;

	private const bool ENABLE_CENTER_VIEW_LETTERBOX = false;

	private const bool ENABLE_SCREEN_CHANGE_RESTART = false;

	private Vector2Int _oldScreenSize = Vector2Int.zero;

	private int _screenSizeChangeTimer;

	private const string PrefScreenChangeNoRestart = "_screenChangeNoRestart";

	private const string PrefLastRestartUptime = "_screenChangeRestartUptime";

	private const float RESTART_COOLDOWN_SECONDS = 60f;

	private bool? _screenChangeAutoRestart;

	private GameObject _sideNode;

	private bool _requestedCenterView;

	private bool? _stableAspectBelowMin;

	private Vector2Int _lastCheckedSize = Vector2Int.zero;

	public bool CenterViewEnabled { get; private set; }

	public bool ScreenChangeAutoRestart
	{
		get
		{
			return false;
		}
		set
		{
			PlayerPrefs.SetInt("_screenChangeNoRestart", (!value) ? 1 : 0);
			_screenChangeAutoRestart = value;
		}
	}

	public void Initialize(bool centerViewEnabled, GameObject sideNode)
	{
		_sideNode = sideNode;
		if (_sideNode != null)
		{
			_sideNode.SetActive(value: false);
		}
		_requestedCenterView = centerViewEnabled;
		PlatformUtils.ApplyStartupOrientationPolicy();
		CenterViewEnabled = ResolveCenterViewEnabled();
		_oldScreenSize = new Vector2Int(Screen.width, Screen.height);
		_lastCheckedSize.Set(Screen.width, Screen.height);
		_stableAspectBelowMin = IsAspectBelowMin();
		_ = CenterViewEnabled;
		ResetViewportAfterOrientationChange();
		StartScreenSizeMonitor();
	}

	private bool ResolveCenterViewEnabled()
	{
		bool result = _requestedCenterView;
		if (PlatformUtils.IsEditor())
		{
			result = true;
		}
		if (PlatformUtils.UsePCStyleWideScreenUI())
		{
			result = false;
		}
		if (PlatformUtils.IsAndroidPlatform() && Screen.width > Screen.height)
		{
			result = false;
		}
		if (PlatformUtils.IsIPad() && Screen.width > Screen.height)
		{
			result = false;
		}
		return result;
	}

	private void StartScreenSizeMonitor()
	{
		if (_screenSizeChangeTimer != 0)
		{
			GlobalScheduler.RemoveLimitUpdator(ref _screenSizeChangeTimer);
		}
		_screenSizeChangeTimer = GlobalScheduler.AddTimeLimitUpdator(1f, OnScreenSizeCheck);
	}

	private void OnScreenSizeCheck(int a, object b, UpdateTimeInfo c)
	{
		if (_oldScreenSize.x != Screen.width || _oldScreenSize.y != Screen.height)
		{
			ApplicationFacade.instance.SendNotification("SCREEN_SIZE_CHANGED", _oldScreenSize);
			Logger.Info($"检测到屏幕大小变化: 从 ({_oldScreenSize.x}x{_oldScreenSize.y}) 变为 ({Screen.width}x{Screen.height})", null, LogTargetType.Runtime | LogTargetType.Network);
			CenterViewEnabled = ResolveCenterViewEnabled();
			ResetViewportAfterOrientationChange();
			PlatformUtils.SyncOrientationAfterScreenChange();
		}
		PlatformUtils.GuardOrientationPolicy();
		CheckAspectRatioRestart();
		_oldScreenSize.Set(Screen.width, Screen.height);
	}

	private bool IsAspectBelowMin()
	{
		int width = Screen.width;
		int height = Screen.height;
		if (width <= 0 || height <= 0)
		{
			return false;
		}
		return (float)height / (float)width < 1.55f;
	}

	private void CheckAspectRatioRestart()
	{
		bool flag = IsAspectBelowMin();
		bool flag2 = _lastCheckedSize.x == Screen.width && _lastCheckedSize.y == Screen.height;
		_lastCheckedSize.Set(Screen.width, Screen.height);
		if (!_stableAspectBelowMin.HasValue)
		{
			_stableAspectBelowMin = flag;
		}
		else
		{
			if (!flag2 || flag == _stableAspectBelowMin.Value)
			{
				return;
			}
			_stableAspectBelowMin = flag;
			if (!ScreenChangeAutoRestart)
			{
				return;
			}
			if (!TryMarkRestart())
			{
				Logger.Warning($"屏幕宽高比跨越阈值: 从 ({_oldScreenSize.x}x{_oldScreenSize.y}) 变为 ({Screen.width}x{Screen.height}), 距上次重启不足 {60f} 秒, 跳过重启");
				return;
			}
			Logger.Warning($"屏幕宽高比跨越阈值: 从 ({_oldScreenSize.x}x{_oldScreenSize.y}) 变为 ({Screen.width}x{Screen.height}), 将重启游戏");
			GlobalScheduler.RemoveLimitUpdator(ref _screenSizeChangeTimer);
			if (ResetGameHandler != null)
			{
				ResetGameHandler();
				return;
			}
			Time.timeScale = 1f;
			CommonUtil.ResetSessionId();
			HostGame.Reset();
		}
	}

	private bool TryMarkRestart()
	{
		float realtimeSinceStartup = Time.realtimeSinceStartup;
		float num = PlayerPrefs.GetFloat("_screenChangeRestartUptime", -1f);
		if (num >= 0f && realtimeSinceStartup >= num && realtimeSinceStartup - num < 60f)
		{
			return false;
		}
		PlayerPrefs.SetFloat("_screenChangeRestartUptime", realtimeSinceStartup);
		return true;
	}

	private void ResetViewportAfterOrientationChange()
	{
		Camera mainCamera = UIContainer.mainCamera;
		if (!(mainCamera == null) && (!(mainCamera.rect.width >= 1f) || !(mainCamera.rect.height >= 1f) || !(mainCamera.rect.x <= 0f)))
		{
			mainCamera.rect = new Rect(0f, 0f, 1f, 1f);
			_sideNode?.SetActive(value: false);
		}
	}

	private void SetupCenterView()
	{
		Canvas component = UIContainer.uiRoot.GetComponent<Canvas>();
		if (!component)
		{
			Logger.Error("uiRoot上没有找到Canvas!");
			return;
		}
		component.renderMode = RenderMode.ScreenSpaceCamera;
		_sideNode?.SetActive(value: false);
		if ((float)Screen.height / (float)Screen.width < 1.55f)
		{
			float num = (float)Screen.height / 1334f;
			component.renderMode = RenderMode.WorldSpace;
			RectTransform obj = component.transform as RectTransform;
			obj.sizeDelta = new Vector2(750f, 1334f);
			obj.localScale *= num;
			float num2 = 750f * num;
			_sideNode?.SetActive(value: true);
			float num3 = num2 / (float)Screen.width;
			UIContainer.mainCamera.rect = new Rect((1f - num3) / 2f, 0f, num3, 1f);
		}
	}
}
