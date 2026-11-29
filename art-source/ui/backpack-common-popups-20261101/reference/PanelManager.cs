/*
 * Generated code file by Il2CppInspector - http://www.djkaty.com - https://github.com/djkaty
 */

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.CompilerServices;
using Cysharp.Threading.Tasks;
using Cysharp.Threading.Tasks.CompilerServices;
using MonsterQuest;

// Image 0: Assembly-CSharp.dll - Assembly: Assembly-CSharp, Version=0.0.0.0, Culture=neutral, PublicKeyToken=null - Types 0-8708

public sealed class PanelManager : SingletonObj<PanelManager> // TypeDefIndex: 6842
{
	// Fields
	[CompilerGenerated]
	private bool _ignoreBackPress_k__BackingField; // 0x21
	public Dictionary<string, PanelBase> _originPanelDic; // 0x28
	public Dictionary<string, PanelBase> panelDic; // 0x30
	public Dictionary<string, SubPanelBase> _originSubPanelDic; // 0x38
	public Dictionary<string, SubPanelBase> subPanelDic; // 0x40
	public List<PanelBase> panelList; // 0x48
	public List<PanelBase> staticPanelList; // 0x50
	public Dictionary<UILayerType, int> currentSortingOrderCountDic; // 0x58
	public Dictionary<ValueTuple<UILayerType, int>, PanelBase> panelSortingOrderDic; // 0x60
	private static List<string> _forceSortingOrderList; // 0x00
	public static HashSet<string> exceptionForceSortingOrder; // 0x08
	public static readonly HashSet<string> destroyExceptionPanels; // 0x10
	private Dictionary<string, ContentsType> unlockKeyMap; // 0x68
	private string _pendingShortCutPath; // 0x70
	private HashSet<System.Type> _exceptionPanelTypeSet; // 0x78

	// Properties
	public bool ignoreBackPress { [CompilerGenerated] get; [CompilerGenerated] set; } // 0x03B36CD8-0x03B36CE0 0x03B36CE0-0x03B36CE8
	public int PanelListCount { get; } // 0x03B36CE8-0x03B36D64 

	// Nested types
	[Serializable]
	[CompilerGenerated]
	private sealed class __c__21<T> // TypeDefIndex: 6838
		where T : PanelBase
	{
		// Fields
		public static readonly __c__21<T> __9;
		public static Comparison<PanelBase> __9__21_0;

		// Constructors
		static __c__21();
		public __c__21();

		// Methods
		internal int _AddPanelList_b__21_0(PanelBase a, PanelBase b);
	}

	[CompilerGenerated]
	private struct _GetSubPanelAsync_d__22 : IAsyncStateMachine // TypeDefIndex: 6839
	{
		// Fields
		public int __1__state; // 0x00
		public AsyncUniTaskMethodBuilder<SubPanelBase> __t__builder; // 0x08
		public PanelManager __4__this; // 0x20
		public string panelName; // 0x28
		private UniTask<SubPanelBase> __u__1; // 0x30

		// Methods
		private void MoveNext(); // 0x03B39660-0x03B39BF8
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine); // 0x03B39BF8-0x03B39C50
	}

	[CompilerGenerated]
	private struct _LoadAsync_d__26<T> : IAsyncStateMachine // TypeDefIndex: 6840
		where T : PanelBase
	{
		// Fields
		public int __1__state;
		public AsyncUniTaskMethodBuilder<PanelBase> __t__builder;
		public PanelManager __4__this;
		public bool init;
		public System.Action callback;
		private string _panelName_5__2;
		[TupleElementNames(new string[2] {"origin", "result" })]
		private UniTask<ValueTuple<PanelBase, PanelBase>> __u__1;

		// Methods
		private void MoveNext();
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine);
	}

	[CompilerGenerated]
	private struct _ReleaseAsync_d__20<T> : IAsyncStateMachine // TypeDefIndex: 6841
		where T : PanelBase
	{
		// Fields
		public int __1__state;
		public AsyncUniTaskMethodBuilder __t__builder;
		public string name;
		public PanelManager __4__this;
		private UniTask.Awaiter __u__1;

		// Methods
		private void MoveNext();
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine);
	}

	// Constructors
	public PanelManager(); // 0x03B38B74-0x03B39310
	static PanelManager(); // 0x03B39310-0x03B39660

	// Methods
	public static bool IsContentOpen(ContentsType contentsType, bool isAlarm = false /* Metadata: 0x0136945C */); // 0x03B2FAD0-0x03B2FBDC
	public void RemovePanel(PanelBase panel); // 0x03B36D64-0x03B36EA4
	public static int GetSortingOrder(string name); // 0x03B36EA4-0x03B36F60
	public async UniTask ReleaseAsync<T>(string name)
		where T : PanelBase;
	public void AddPanelList<T>(T panel)
		where T : PanelBase;
	public async UniTask<SubPanelBase> GetSubPanelAsync(string panelName); // 0x03B36F60-0x03B370CC
	public SubPanelBase GetSubPanel(string panelName); // 0x03B370CC-0x03B373EC
	public bool IsSubPanelExist(string panelName); // 0x03B373EC-0x03B37508
	public PanelBase Get(string panelName, bool init = false /* Metadata: 0x0136945D */); // 0x03B37508-0x03B3799C
	public async UniTask<PanelBase> LoadAsync<T>(bool init = false /* Metadata: 0x0136945E */, System.Action callback = null)
		where T : PanelBase;
	public PanelBase GetFirst(PanelBase first, PanelBase second); // 0x03B3799C-0x03B37A00
	public bool IsShow<T>()
		where T : PanelBase;
	public void HideAll(); // 0x03B2CF50-0x03B2D264
	public void SetCanvasTeyp_PanelCommon(UICanvasType canvasType); // 0x03B37A00-0x03B37CFC
	public bool ConsumeShortCut(string path); // 0x03B37CFC-0x03B37D84
	public void ShortCut(string path, bool isAllHide = false /* Metadata: 0x0136945F */); // 0x03B37D84-0x03B384F4
	public void BackPressForce(); // 0x03B384F4-0x03B38610
	public PanelBase GetLastPanel(); // 0x03B38610-0x03B386C0
	public PanelBase GetLastPopup(); // 0x03B386C0-0x03B387F0
	public int GetTotalPanelCount(); // 0x03B387F0-0x03B38884
	public bool IsAllFadePopupHide(); // 0x03B38884-0x03B389C0
	public bool IsExceptionShopUI(UILayerType layerType, string showPanelName); // 0x03B389C0-0x03B38B74
}

