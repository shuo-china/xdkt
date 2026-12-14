using Host_UnityEngine;

public class UIContainer
{
	private static Camera _mainCamera;

	public static RectTransform effectLayer { get; private set; }

	public static RectTransform guideLayer { get; private set; }

	public static RectTransform popLayer { get; private set; }

	public static RectTransform uiLayer { get; private set; }

	public static RectTransform sceneLayer { get; private set; }

	public static RectTransform topLayer { get; private set; }

	public static RectTransform uiRoot { get; private set; }

	public static Camera uiCamera { get; private set; }

	public static GameObject uiCache { get; private set; }

	public static Camera mainCamera
	{
		get
		{
			if (!_mainCamera)
			{
				_mainCamera = Camera.main;
				if (_mainCamera == null)
				{
					_mainCamera = GameObject.FindWithTag("MainCamera").GetComponent<Camera>();
				}
			}
			return _mainCamera;
		}
		set
		{
			_mainCamera = value;
		}
	}

	public static void Initialize(RectTransform root, RectTransform effect, RectTransform guide, RectTransform pop, RectTransform flatui, RectTransform top, RectTransform scene, Camera uiCam, GameObject cache)
	{
		uiRoot = root;
		effectLayer = effect;
		guideLayer = guide;
		popLayer = pop;
		uiLayer = flatui;
		topLayer = top;
		sceneLayer = scene;
		uiCamera = uiCam;
		uiCache = cache;
	}
}
