using Host;
using Host_UnityEngine;

public class BaseGamePopupView : AbstractPopupView, IResourceUnit
{
	public GameObject returnBtn;

	public Animator viewAnim;

	public GameObject helpBtn;

	private GameObject _closeBtn;

	private string _audio;

	private BasePopupAnimation _popupAnimation;

	public string id => gameObject.name;

	public bool isActive => gameObject.activeInHierarchy;

	public override BasePopupAnimation popupAnimation
	{
		get
		{
			if (_popupAnimation == null)
			{
				_popupAnimation = new ExpandPopupAnimation(this);
			}
			return _popupAnimation;
		}
	}

	public BaseGamePopupView(GameObject viewObj, string returnBtnClickAudioId = null)
		: base(viewObj)
	{
		Object singleProperty = _viewSkin.GetSingleProperty("returnBtn");
		if (singleProperty != null)
		{
			returnBtn = singleProperty as GameObject;
			if (returnBtn == null)
			{
				returnBtn = ((singleProperty is UIButton uIButton) ? uIButton.gameObject : null);
			}
			if (returnBtn == null)
			{
				returnBtn = ((singleProperty is UGUIButtonEx uGUIButtonEx) ? uGUIButtonEx.gameObject : null);
			}
		}
		_ = returnBtn != null;
		Object singleProperty2 = _viewSkin.GetSingleProperty("helpBtn");
		if (singleProperty2 != null)
		{
			helpBtn = singleProperty2 as GameObject;
			if (helpBtn == null)
			{
				helpBtn = ((singleProperty2 is UIButton uIButton2) ? uIButton2.gameObject : null);
			}
			if (helpBtn == null)
			{
				helpBtn = ((singleProperty2 is UGUIButtonEx uGUIButtonEx2) ? uGUIButtonEx2.gameObject : null);
			}
		}
		Object singleProperty3 = _viewSkin.GetSingleProperty("viewAnim");
		if (singleProperty3 != null)
		{
			viewAnim = singleProperty3 as Animator;
		}
	}

	public void SetCloseBtn(GameObject go, string audio = null)
	{
		if (_closeBtn == null)
		{
			_closeBtn = go;
			UIEventListener.OnClick(_closeBtn).AddListener(OnCloseBtnClick);
			_audio = (string.IsNullOrEmpty(audio) ? "button_return_01" : audio);
		}
	}

	private void OnCloseBtnClick(GameObject go)
	{
		AudioFacade.PlayOnce(_audio);
	}

	public override void Dispose()
	{
		if (_closeBtn != null)
		{
			UIEventListener.OnClick(_closeBtn).RemoveListener(OnCloseBtnClick);
			_closeBtn = null;
		}
		base.Dispose();
	}
}
