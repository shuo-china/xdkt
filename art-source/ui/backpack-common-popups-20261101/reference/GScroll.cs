/*
 * Generated code file by Il2CppInspector - http://www.djkaty.com - https://github.com/djkaty
 */

using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.CompilerServices;
using Cysharp.Threading.Tasks;
using Cysharp.Threading.Tasks.CompilerServices;
using MEC;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

// Image 0: Assembly-CSharp.dll - Assembly: Assembly-CSharp, Version=0.0.0.0, Culture=neutral, PublicKeyToken=null - Types 0-8708

[RequireComponent(typeof(ScrollRect))]
public sealed class GScroll : MonoBehaviour, IEndDragHandler // TypeDefIndex: 6539
{
	// Fields
	public static System.Action scrollAction_Global; // 0x00
	[SerializeField]
	private RectTransform cellPrefab; // 0x20
	[SerializeField]
	private RectOffset padding; // 0x28
	[SerializeField]
	private Vector2 spacing; // 0x30
	[SerializeField]
	private bool cancelDragIfFits; // 0x38
	[SerializeField]
	private int gridCount; // 0x3C
	[SerializeField]
	private bool multiSize; // 0x40
	[SerializeField]
	private bool isGroup; // 0x41
	private string _cellPrefabKey; // 0x48
	private bool _isInit; // 0x50
	private bool _isVertical; // 0x51
	private RectTransform _rectTrnScroll; // 0x58
	public RectTransform rectTrnContent; // 0x60
	private ScrollRect _scrollRect; // 0x68
	private float _cellSize; // 0x70
	private bool _isGrid; // 0x74
	private int _cellCount; // 0x78
	private float _cacheSpacing; // 0x7C
	private float _cachePadding; // 0x80
	private float _cachePaddingBoth; // 0x84
	private float _cacheGridCellOtherSize; // 0x88
	private float _cacheGridFirstCellOtherPos; // 0x8C
	private int _prevTopData; // 0x90
	private float _originRectSize; // 0x94
	private Vector2 _forceCellSizeDelta; // 0x98
	private List<ScrollCellBase> _cellPoolList; // 0xA0
	private List<ScrollCellBase> _cellList; // 0xA8
	private List<RectTransform> _cellRectList; // 0xB0
	[CompilerGenerated]
	private readonly List<object> _DataList_k__BackingField; // 0xB8
	private List<IScrollMultiSizeCell> _multiSizeCellList; // 0xC0
	[CompilerGenerated]
	private Action<PointerEventData> onEndDragAction; // 0xC8
	[CompilerGenerated]
	private bool _IsEnableDrag_k__BackingField; // 0xD0
	private Action<Vector2> _scrollAction; // 0xD8
	public Action<int, ScrollCellBase> UpdateAction; // 0xE0
	private System.Action _updateCellsAction; // 0xE8
	private Action<int> _onChangedTopCellIndex; // 0xF0
	private const float _scrollEndVelocity = 300f; // Metadata: 0x01369065
	private CoroutineHandle _dragEndHandle; // 0xF8
	public bool isMagnetOption; // 0xFC

	// Properties
	public ScrollRect ScrollRect { get; } // 0x03AAFD5C-0x03AAFDA4 
	public List<object> DataList { [CompilerGenerated] get; } // 0x03AAFDA4-0x03AAFDAC 
	public bool IsEnableDrag { [CompilerGenerated] get; [CompilerGenerated] private set; } // 0x03AAFF0C-0x03AAFF14 0x03AAFF14-0x03AAFF1C
	public float CellSize { get; } // 0x03AAFF1C-0x03AAFF6C 
	public float Padding { get; } // 0x03AAFF6C-0x03AAFFB4 
	public float Spacing { get; } // 0x03AAFFB4-0x03AAFFFC 
	private float ContentSize { get; } // 0x03AAFFFC-0x03AB0100 
	private float ScrollRectSize { get; } // 0x03AB0100-0x03AB0204 

	// Events
	public event Action<PointerEventData> onEndDragAction {
		add; // 0x03AAFDAC-0x03AAFE5C
		remove; // 0x03AAFE5C-0x03AAFF0C
	}

	// Nested types
	[CompilerGenerated]
	private sealed class __c__DisplayClass62_0<T_Data, T_Cell> // TypeDefIndex: 6534
		where T_Cell : ScrollCellBase<T_Data>
	{
		// Fields
		public GScroll __4__this;
		public Action<T_Data, T_Cell> setAction;

		// Constructors
		public __c__DisplayClass62_0();

		// Methods
		internal void _SetDataProcess_b__0(int index, ScrollCellBase cell);
	}

	[CompilerGenerated]
	private sealed class _DragEndIE_d__91 : IEnumerator<float> // TypeDefIndex: 6535
	{
		// Fields
		private int __1__state; // 0x10
		private float __2__current; // 0x14
		public GScroll __4__this; // 0x18

		// Properties
		float IEnumerator<System.Single>.Current { [DebuggerHidden] get; } // 0x03AB26EC-0x03AB26F4 
		object IEnumerator.Current { [DebuggerHidden] get; } // 0x03AB272C-0x03AB2754 

		// Constructors
		[DebuggerHidden]
		public _DragEndIE_d__91(int __1__state); // 0x03AB244C-0x03AB2474

		// Methods
		[DebuggerHidden]
		void IDisposable.Dispose(); // 0x03AB2660-0x03AB2664
		private bool MoveNext(); // 0x03AB2664-0x03AB26EC
		[DebuggerHidden]
		void IEnumerator.Reset(); // 0x03AB26F4-0x03AB272C
	}

	[CompilerGenerated]
	private struct _Init_d__52<T> : IAsyncStateMachine // TypeDefIndex: 6536
		where T : ScrollCellBase
	{
		// Fields
		public int __1__state;
		public AsyncUniTaskMethodBuilder __t__builder;
		public GScroll __4__this;

		// Methods
		private void MoveNext();
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine);
	}

	[CompilerGenerated]
	private struct _Init_d__53 : IAsyncStateMachine // TypeDefIndex: 6537
	{
		// Fields
		public int __1__state; // 0x00
		public AsyncUniTaskMethodBuilder __t__builder; // 0x08
		public GScroll __4__this; // 0x18

		// Methods
		private void MoveNext(); // 0x03AB2754-0x03AB2F14
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine); // 0x03AB2F14-0x03AB2F20
	}

	[CompilerGenerated]
	private struct _SetDataProcess_d__62<T_Data, T_Cell> : IAsyncStateMachine // TypeDefIndex: 6538
		where T_Cell : ScrollCellBase<T_Data>
	{
		// Fields
		public int __1__state;
		public AsyncUniTaskVoidMethodBuilder __t__builder;
		public GScroll __4__this;
		public Action<T_Data, T_Cell> setAction;
		public IList<T_Data> list;
		public int addCount;
		private UniTask.Awaiter __u__1;

		// Methods
		private void MoveNext();
		[DebuggerHidden]
		private void SetStateMachine(IAsyncStateMachine stateMachine);
	}

	// Constructors
	public GScroll(); // 0x03AB2474-0x03AB2660

	// Methods
	public async UniTask Init<T>()
		where T : ScrollCellBase;
	public async UniTask Init(); // 0x03AB0204-0x03AB02D8
	public void AddPoolInChildrens<T>(RectTransform root = null)
		where T : ScrollCellBase;
	private void AddPool<T>(T t)
		where T : ScrollCellBase;
	private ScrollCellBase GetFromPool(int index); // 0x03AB02D8-0x03AB03A0
	private RectTransform GetCell(int index); // 0x03AB03A0-0x03AB0560
	public void SetCell<T>()
		where T : IScrollCell;
	public void ForceCellSizeBeforCreateCells(Vector2 sizeDelta); // 0x03AB0560-0x03AB05C4
	public void SetData<T_Data, T_Cell>(IList<T_Data> list, Action<T_Data, T_Cell> setAction = null, int addCount = 0 /* Metadata: 0x01369054 */)
		where T_Cell : ScrollCellBase<T_Data>;
	private async UniTaskVoid SetDataProcess<T_Data, T_Cell>(IList<T_Data> list, Action<T_Data, T_Cell> setAction = null, int addCount = 0 /* Metadata: 0x01369055 */)
		where T_Cell : ScrollCellBase<T_Data>;
	public void SetData<T1>(IList<T1> list, int addCount = 0 /* Metadata: 0x01369056 */);
	public void SetData<T>(ICollection<T> list);
	public void UpdateAll(); // 0x03AB05C4-0x03AB0660
	private void OnScrollPosChanged(Vector2 pos); // 0x03AB0778-0x03AB0858
	private void CreateCells(); // 0x03AB0858-0x03AB0DC8
	public void AddUpdateCellsAction(System.Action action); // 0x03AB0DC8-0x03AB0E94
	public void AddOnChangedTopCellIndex(Action<int> onChanged); // 0x03AB0E94-0x03AB0EF8
	private void UpdateCells(bool forceUpdate); // 0x03AB0660-0x03AB0778
	private void UpdateCell(int cellIndex, int topDataIndex, int topCellIndex, bool forceUpdate); // 0x03AB112C-0x03AB149C
	public void Move(int cellDataIndex, bool isAnim = false /* Metadata: 0x01369057 */, float duration = 0.5f /* Metadata: 0x01369058 */, float offset = 0f /* Metadata: 0x0136905C */); // 0x03AB16B4-0x03AB188C
	public void MoveToMid(int cellDataIndex, bool isAnim = false /* Metadata: 0x01369060 */, float duration = 0.5f /* Metadata: 0x01369061 */); // 0x03AB19C8-0x03AB1BAC
	private void MoveContent(float pos, float duration); // 0x03AB18E4-0x03AB19C8
	public bool IsCellToMid(int cellDataIndex); // 0x03AB1BAC-0x03AB1C14
	public float GetGroupCellPos(int index); // 0x03AB1E84-0x03AB201C
	public float GetCellPos(int dataIndex); // 0x03AB149C-0x03AB16B4
	public int GetGridCount(); // 0x03AB201C-0x03AB2064
	public void AddScrollAaction(Action<Vector2> action); // 0x03AB2064-0x03AB214C
	public void RemoveScrollAction(Action<Vector2> action); // 0x03AB214C-0x03AB2234
	public List<ScrollCellBase> GetCellList(); // 0x03AB2234-0x03AB227C
	private int GetTopCellDataIndex(); // 0x03AB0EF8-0x03AB112C
	public int GetMidCellDataIndex(); // 0x03AB1C14-0x03AB1E84
	public void KillDragEndIE(); // 0x03AB227C-0x03AB2310
	void IEndDragHandler.OnEndDrag(PointerEventData eventData); // 0x03AB2310-0x03AB23A8
	[IteratorStateMachine(typeof(_DragEndIE_d__91))]
	private IEnumerator<float> DragEndIE(); // 0x03AB23A8-0x03AB244C
	public void StopScrollMovement(); // 0x03AB188C-0x03AB18E4
}

