/*
 * Generated code file by Il2CppInspector - http://www.djkaty.com - https://github.com/djkaty
 */

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.CompilerServices;
using System.Threading;
using Cysharp.Threading.Tasks;
using Cysharp.Threading.Tasks.CompilerServices;
using MonsterQuest;
using UnityEngine;

// Image 0: Assembly-CSharp.dll - Assembly: Assembly-CSharp, Version=0.0.0.0, Culture=neutral, PublicKeyToken=null - Types 0-8708

public class PanelBase : MonoBehaviour // TypeDefIndex: 6567
{
	// Fields
	public static bool IsCanSetUI; // 0x00
	public string PanelName; // 0x20
	public int orderIndex; // 0x28
	private int siblingIndex; // 0x2C
	public SoundKeyType ShowSound; // 0x30
	public SoundKeyType HideSound; // 0x34
	public UnityEngine.Transform tfSubPanelRoot; // 0x38
	public PanelType panelType; // 0x40
	public UICanvasType canvasType; // 0x44
	public UILayerType layerType; // 0x48
	private UILayerType currentLayer; // 0x4C
	[CompilerGenerated]
	private bool _IsShow_k__BackingField; // 0x50
	[CompilerGenerated]
	private bool _IsLoading_k__BackingField; // 0x51
	public System.Action _hideAction; // 0x58
	[CompilerGenerated]
	private bool _IsInitPanel_k__BackingField; // 0x60
	public bool isNotHideOnce; // 0x61
	public bool isPartTop; // 0x62
	public bool releaseWhenHide; // 0x63
	public bool destroyWhenHide; // 0x64
	public static bool ForceDestroyWhenHide; // 0x01
	[SerializeField]
	public List<SubPanelData> subPanelDataList; // 0x68
	public Action<SubPanelBase> onUpdateSubPanel; // 0x70
	public bool isSameButtonHide; // 0x78
	public SubPanelBase lastShowSubPanel; // 0x80
	private bool firstShow; // 0x88
	private Vector3 originPosition; // 0x8C

	// Properties
	public UnityEngine.Transform SubPanelRoot { get; } // 0x03AB4DC4-0x03AB4E7C 
	public bool IsShow { [CompilerGenerated] get; [CompilerGenerated] private set; } // 0x03AB4E7C-0x03AB4E84 0x03AB4E84-0x03AB4E8C
	public bool IsLoading { [CompilerGenerated] get; [CompilerGenerated] private set; } // 0x03AB4E8C-0x03AB4E94 0x03AB4E94-0x03AB4E9C
	public PanelBase PrevPanel { get; } // 0x03AB4E9C-0x03AB50A4 
	public bool IsInitPanel { [CompilerGenerated] get; [CompilerGenerated] private set; } // 0x03AB50A4-0x03AB50AC 0x03AB50AC-0x03AB50B4
	private bool IsLastPanel { get; } // 0x03AB50B4-0x03AB516C 
	protected bool ShouldDestroyWhenHide { get; } // 0x03AB516C-0x03AB527C 
	private bool CheckSubPanelDataList { get; } // 0x03AB6A38-0x03AB6AC4 

	// Nested types
	[CompilerGenerated]
	private sealed class __c__DisplayClass59_0 // TypeDefIndex: 6558
	{
		// Fields
		public UniTaskCompletionSource tcs; // 0x10

		// Constructors
		public __c__DisplayClass59_0(); // 0x03AB89C0-0x03AB89C8

		// Methods
		internal void _HideAsync_b__0(); // 0x03AB89C8-0x03AB89E0
	}

	[CompilerGenerated]
	private struct _GetPrefabAsync_d__43 : IAsyncStateMachine // TypeDefIndex: 6559
	{
		// Fields
		public int __1__state; // 0x00
		[TupleElementNames(new string[2] {"origin", "result" })]
		public AsyncUniTaskMethodBuilder<ValueTuple<PanelBase, PanelBase>> __t__builder; // 0x08
		public string panelName; // 0x28
		public bool init; // 0x30
		private UniTask<PanelBase> __u__1; // 0x38

		// Methods
		private void MoveNext(); // 0x03AB89E0-0x03AB8E9C
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine); // 0x03AB8E9C-0x03AB8EF4
	}

	[CompilerGenerated]
	private struct _GetSubPanelAsync_d__44<TSubPanel> : IAsyncStateMachine // TypeDefIndex: 6560
		where TSubPanel : SubPanelBase
	{
		// Fields
		public int __1__state;
		public AsyncUniTaskMethodBuilder<TSubPanel> __t__builder;
		public PanelBase __4__this;

		// Methods
		private void MoveNext();
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine);
	}

	[CompilerGenerated]
	private struct _HideAsync_d__59 : IAsyncStateMachine // TypeDefIndex: 6561
	{
		// Fields
		public int __1__state; // 0x00
		public AsyncUniTaskMethodBuilder __t__builder; // 0x08
		public PanelBase __4__this; // 0x18
		private UniTask.Awaiter __u__1; // 0x20

		// Methods
		private void MoveNext(); // 0x03AB8EF4-0x03AB938C
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine); // 0x03AB938C-0x03AB9398
	}

	[CompilerGenerated]
	private struct _HideInternal_d__61 : IAsyncStateMachine // TypeDefIndex: 6562
	{
		// Fields
		public int __1__state; // 0x00
		public AsyncUniTaskVoidMethodBuilder __t__builder; // 0x08
		public PanelBase __4__this; // 0x10
		private CancellationToken _cancellationToken_5__2; // 0x18
		private List<SubPanelData> __7__wrap2; // 0x20
		private UniTask.Awaiter __u__1; // 0x38

		// Methods
		private void MoveNext(); // 0x03AB9398-0x03ABA3B8
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine); // 0x03ABA494-0x03ABA4A0
	}

	[CompilerGenerated]
	private struct _LoadingAsync_d__51 : IAsyncStateMachine // TypeDefIndex: 6563
	{
		// Fields
		public int __1__state; // 0x00
		public AsyncUniTaskMethodBuilder<bool> __t__builder; // 0x08
		private UniTask.Awaiter __u__1; // 0x20

		// Methods
		private void MoveNext(); // 0x03ABA4A0-0x03ABA7F4
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine); // 0x03ABA7F4-0x03ABA84C
	}

	[CompilerGenerated]
	private struct _OnHide_d__68 : IAsyncStateMachine // TypeDefIndex: 6564
	{
		// Fields
		public int __1__state; // 0x00
		public AsyncUniTaskMethodBuilder __t__builder; // 0x08

		// Methods
		private void MoveNext(); // 0x03ABA84C-0x03ABA900
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine); // 0x03ABA900-0x03ABA90C
	}

	[CompilerGenerated]
	private struct _ReleaseAsync_d__64 : IAsyncStateMachine // TypeDefIndex: 6565
	{
		// Fields
		public int __1__state; // 0x00
		public AsyncUniTaskMethodBuilder __t__builder; // 0x08

		// Methods
		private void MoveNext(); // 0x03ABA90C-0x03ABA9C0
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine); // 0x03ABA9C0-0x03ABA9CC
	}

	[CompilerGenerated]
	private struct _ShowAsync_d__50 : IAsyncStateMachine // TypeDefIndex: 6566
	{
		// Fields
		public int __1__state; // 0x00
		public AsyncUniTaskMethodBuilder __t__builder; // 0x08
		public PanelBase __4__this; // 0x18
		private UniTask<bool> __u__1; // 0x20

		// Methods
		private void MoveNext(); // 0x03ABA9CC-0x03ABAD58
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine); // 0x03ABAD58-0x03ABAD64
	}

	// Constructors
	public PanelBase(); // 0x03AB8928-0x03AB89C0

	// Methods
	public TSubPanel GetSubPanel<TSubPanel>()
		where TSubPanel : SubPanelBase;
	public static ValueTuple<PanelBase, PanelBase> GetPrefab(string panelName, bool init = false /* Metadata: 0x0136906C */); // 0x03AB527C-0x03AB54E4
	public static async UniTask<ValueTuple<PanelBase, PanelBase>> GetPrefabAsync(string panelName, bool init = false /* Metadata: 0x0136906D */); // 0x03AB54E4-0x03AB5640
	public async UniTask<TSubPanel> GetSubPanelAsync<TSubPanel>()
		where TSubPanel : SubPanelBase;
	private TSubPanel GetSubPanel<TSubPanel>(string subPanelName)
		where TSubPanel : SubPanelBase;
	public SubPanelBase GetSubPanel(string panelName); // 0x03AB5640-0x03AB5970
	public virtual void InitPanel(); // 0x03AB5FA0-0x03AB6440
	public RectTransform GetParent(UILayerType type); // 0x03AB6440-0x03AB65D0
	public void SetLayer(UILayerType type); // 0x03AB67A0-0x03AB6844
	public async UniTask ShowAsync(); // 0x03AB6844-0x03AB691C
	protected virtual async UniTask<bool> LoadingAsync(); // 0x03AB691C-0x03AB6A38
	protected virtual void RefreshUIParentsByState(); // 0x03AB6AC4-0x03AB6B08
	public virtual void Show(); // 0x03AB6B08-0x03AB7150
	private void ShowPanel(); // 0x03AB7150-0x03AB72C4
	public void OnlyHide(); // 0x03AB72C4-0x03AB7374
	public async UniTask HideAsync(); // 0x03AB7374-0x03AB744C
	public virtual void Hide(); // 0x03AB744C-0x03AB753C
	private async UniTaskVoid HideInternal(); // 0x03AB753C-0x03AB7610
	public void SetHideAction(System.Action action); // 0x03AB7610-0x03AB7674
	protected virtual void OnRelease(); // 0x03AB7674-0x03AB76B8
	public virtual async UniTask ReleaseAsync(); // 0x03AB76B8-0x03AB777C
	protected virtual void OnInit(); // 0x03AB777C-0x03AB77C0
	protected virtual void OnShow(); // 0x03AB77C0-0x03AB7804
	protected virtual void OnShowLate(); // 0x03AB7804-0x03AB7848
	protected virtual async UniTask OnHide(); // 0x03AB7848-0x03AB790C
	protected virtual void OnReShow(); // 0x03AB790C-0x03AB7950
	public virtual void BackPress(); // 0x03AB7950-0x03AB7C34
	public void MoveOutside(); // 0x03AB7C34-0x03AB7D2C
	public void MoveInside(); // 0x03AB7D2C-0x03AB7D8C
	public virtual void LocalShortCut(string path); // 0x03AB7D8C-0x03AB7DE4
	public void FindGetInit(PanelBase panel); // 0x03AB7DE4-0x03AB7FAC
	public bool CheckAllHideSubPanel(); // 0x03AB7FAC-0x03AB8230
	protected bool IsShowSubPanels(); // 0x03AB8230-0x03AB8494
	private void OnUpdateSubPanel(); // 0x03AB8494-0x03AB8714
	public virtual void SetCanvas(UICanvasType canvasType); // 0x03AB8714-0x03AB876C
	protected virtual void OnDestroy(); // 0x03AB876C-0x03AB8928
}

