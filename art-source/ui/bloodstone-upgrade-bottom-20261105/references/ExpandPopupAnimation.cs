using System;
using Host;
using Host_DG.Tweening;
using Host_UnityEngine;

public class ExpandPopupAnimation : BasePopupAnimation
{
	public enum AnimType
	{
		ExpandInShrinkOut,
		ExpandInExpandOut,
		ShrinkInShrinkOut,
		ShrinkInExpandOut
	}

	private const float DEFAULT_DURATION = 0.1f;

	private const float EXPAND_IN_ORIGIN_SCALE = 0.5f;

	private const float SHRINK_IN_ORIGIN_SCALE = 2.5f;

	private Tweener _tweenScale;

	private Tweener _tweenPosition;

	private IPopupView _targetView;

	public AnimType animType;

	public Vector3 offset;

	public ExpandPopupAnimation(IPopupView popupView, float duration = 0.1f, PopupAnimationPlayMode aniPlayMode = PopupAnimationPlayMode.OnOpen)
		: base(popupView, aniPlayMode, duration)
	{
		animType = AnimType.ExpandInShrinkOut;
		offset = Vector3.zero;
		_targetView = popupView;
	}

	private Vector3 GetPosition()
	{
		return _targetView.localPosition;
	}

	private void SetPosition(Vector3 value)
	{
		_targetView.localPosition = value;
	}

	private Vector3 GetScale()
	{
		return _targetView.localScale;
	}

	private void SetScale(Vector3 value)
	{
		_targetView.localScale = value;
	}

	public override void StartAnimation(Action<PopupParam> completeCallback, float duration, PopupParam context = null, bool reverse = false)
	{
		StopAnimation();
		base.StartAnimation(completeCallback, duration, context, reverse);
		if (!reverse)
		{
			AnimType animType = this.animType;
			if ((uint)animType > 1u && (uint)(animType - 2) <= 1u)
			{
				_targetView.localScale = Vector3.one * 2.5f;
			}
			else
			{
				_targetView.localScale = Vector3.one * 0.5f;
			}
			_tweenScale = DOTween.To(GetScale, SetScale, Vector3.one, duration);
			_tweenScale.SetEase(Ease.OutBack);
			if (offset != Vector3.zero)
			{
				animType = this.animType;
				if ((uint)animType > 1u && (uint)(animType - 2) <= 1u)
				{
					_targetView.localPosition = offset * 2.5f;
				}
				else
				{
					_targetView.localPosition = offset * 0.5f;
				}
				_tweenPosition = DOTween.To(GetPosition, SetPosition, Vector3.zero, duration);
				_tweenPosition.SetEase(Ease.InOutSine);
			}
		}
		else
		{
			_targetView.localScale = Vector3.one;
			switch (this.animType)
			{
			case AnimType.ExpandInShrinkOut:
			case AnimType.ShrinkInShrinkOut:
				_tweenScale = DOTween.To(GetScale, SetScale, Vector3.one * 0.1f, duration);
				break;
			default:
				_tweenScale = DOTween.To(GetScale, SetScale, Vector3.one * 2.5f, duration);
				break;
			}
			_tweenScale.SetEase(Ease.InSine);
			if (offset != Vector3.zero)
			{
				_targetView.localPosition = Vector3.zero;
				switch (this.animType)
				{
				case AnimType.ExpandInShrinkOut:
				case AnimType.ShrinkInShrinkOut:
					_tweenPosition = DOTween.To(GetPosition, SetPosition, offset, duration);
					break;
				default:
					_tweenPosition = DOTween.To(GetPosition, SetPosition, offset * 2.5f, duration);
					break;
				}
				_tweenScale.SetEase(Ease.InSine);
			}
		}
		if (_tweenScale != null)
		{
			_tweenScale.SetAutoKill(autoKillOnCompletion: true);
		}
		if (_tweenPosition != null)
		{
			_tweenPosition.SetAutoKill(autoKillOnCompletion: true);
		}
	}

	protected override void AnimationEnds(int updator, object args, UpdateTimeInfo info)
	{
		if (_tweenScale != null)
		{
			if (!_tweenScale.IsComplete())
			{
				_tweenScale.Complete(withCallbacks: false);
			}
			_tweenScale.Kill();
			_tweenScale = null;
		}
		if (_tweenPosition != null)
		{
			if (!_tweenPosition.IsComplete())
			{
				_tweenPosition.Complete(withCallbacks: false);
			}
			_tweenPosition.Kill();
			_tweenPosition = null;
		}
		base.AnimationEnds(updator, args, info);
	}

	public override void StopAnimation()
	{
		if (_tweenScale != null)
		{
			_tweenScale.Kill();
			_tweenScale = null;
		}
		if (_tweenPosition != null)
		{
			_tweenPosition.Kill();
			_tweenPosition = null;
		}
		base.StopAnimation();
	}
}
