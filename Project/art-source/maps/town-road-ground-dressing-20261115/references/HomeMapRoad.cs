using System;
using System.Reflection;
using System.Runtime.CompilerServices;
using FM_Mono;
using Host_System.Collections.Generic;
using Host_UnityEngine;

namespace Host_Config;

[NativeName("Config.HomeMapRoad, Assembly-CSharp, Version=0.0.0.0, Culture=neutral, PublicKeyToken=null")]
public sealed class HomeMapRoad : MonoBehaviour
{
	[NativeName("Config.HomeMapRoad+RoadNode, Assembly-CSharp, Version=0.0.0.0, Culture=neutral, PublicKeyToken=null")]
	public sealed class RoadNode
	{
		internal int _monoHandle;

		private static readonly string HOST_TYPE;

		private static RegisterState _wrapState;

		public Vector3 worldPos
		{
			get
			{
				if (_wrapState > RegisterState.Reflection)
				{
					return default;
				}
				if (_wrapState == RegisterState.Wrapped)
				{
					return G_worldPos_Impl3966164038(_monoHandle);
				}
				return NativeUtility.GetField<Vector3>(this, MethodBase.GetCurrentMethod(), "worldPos");
			}
			set
			{
				if (_wrapState == RegisterState.Wrapped)
				{
					S_worldPos_Impl3966164038(_monoHandle, value);
				}
				else if (_wrapState <= RegisterState.Reflection)
				{
					NativeUtility.SetField(this, MethodBase.GetCurrentMethod(), "worldPos", value);
				}
			}
		}

		public int index
		{
			get
			{
				if (_wrapState > RegisterState.Reflection)
				{
					return 0;
				}
				if (_wrapState == RegisterState.Wrapped)
				{
					return G_index_Impl3802662998(_monoHandle);
				}
				return NativeUtility.GetField<int>(this, MethodBase.GetCurrentMethod(), "index");
			}
			set
			{
				if (_wrapState == RegisterState.Wrapped)
				{
					S_index_Impl3802662998(_monoHandle, value);
				}
				else if (_wrapState <= RegisterState.Reflection)
				{
					NativeUtility.SetField(this, MethodBase.GetCurrentMethod(), "index", value);
				}
			}
		}

		public unsafe string name
		{
			get
			{
				if (_wrapState > RegisterState.Reflection)
				{
					return null;
				}
				if (_wrapState == RegisterState.Wrapped)
				{
					return G_name_Impl4259967470(_monoHandle);
				}
				return NativeUtility.GetField<string>(this, MethodBase.GetCurrentMethod(), "name");
			}
			set
			{
				if (_wrapState == RegisterState.Wrapped)
				{
					fixed (void* ptr = value)
					{
						S_name_Impl4259967470(_monoHandle, (IntPtr)ptr);
					}
				}
				else if (_wrapState <= RegisterState.Reflection)
				{
					NativeUtility.SetField(this, MethodBase.GetCurrentMethod(), "name", value);
				}
			}
		}

		[MethodImpl(MethodImplOptions.InternalCall)]
		private static extern int Ctor2142046568(RoadNode self);

		[MethodImpl(MethodImplOptions.InternalCall)]
		private static extern Vector3 G_worldPos_Impl3966164038(int self);

		[MethodImpl(MethodImplOptions.InternalCall)]
		private static extern void S_worldPos_Impl3966164038(int self, Vector3 value);

		[MethodImpl(MethodImplOptions.InternalCall)]
		private static extern int G_index_Impl3802662998(int self);

		[MethodImpl(MethodImplOptions.InternalCall)]
		private static extern void S_index_Impl3802662998(int self, int value);

		[MethodImpl(MethodImplOptions.InternalCall)]
		private static extern string G_name_Impl4259967470(int self);

		[MethodImpl(MethodImplOptions.InternalCall)]
		private static extern void S_name_Impl4259967470(int self, IntPtr value);

		static RoadNode()
		{
			HOST_TYPE = "Config.HomeMapRoad+RoadNode, Assembly-CSharp, Version=0.0.0.0, Culture=neutral, PublicKeyToken=null";
			_wrapState = NativeUtility.RegisterScriptClass(HOST_TYPE, typeof(RoadNode));
		}

		internal RoadNode(IPlaceHolder val)
		{
			_monoHandle = 0;
		}

		public RoadNode()
		{
			if (_wrapState == RegisterState.Wrapped)
			{
				_monoHandle = Ctor2142046568(this);
			}
			else if (_wrapState > RegisterState.Reflection)
			{
				_monoHandle = 0;
			}
			else
			{
				_monoHandle = NativeUtility.CreateInstance(this, typeof(RoadNode));
			}
		}
	}

	[NativeName("Config.HomeMapRoad+RoadLine, Assembly-CSharp, Version=0.0.0.0, Culture=neutral, PublicKeyToken=null")]
	public sealed class RoadLine
	{
		internal int _monoHandle;

		private static readonly string HOST_TYPE;

		private static RegisterState _wrapState;

		public int a
		{
			get
			{
				if (_wrapState > RegisterState.Reflection)
				{
					return 0;
				}
				if (_wrapState == RegisterState.Wrapped)
				{
					return G_a_Impl3802662998(_monoHandle);
				}
				return NativeUtility.GetField<int>(this, MethodBase.GetCurrentMethod(), "a");
			}
			set
			{
				if (_wrapState == RegisterState.Wrapped)
				{
					S_a_Impl3802662998(_monoHandle, value);
				}
				else if (_wrapState <= RegisterState.Reflection)
				{
					NativeUtility.SetField(this, MethodBase.GetCurrentMethod(), "a", value);
				}
			}
		}

		public int b
		{
			get
			{
				if (_wrapState > RegisterState.Reflection)
				{
					return 0;
				}
				if (_wrapState == RegisterState.Wrapped)
				{
					return G_b_Impl3802662998(_monoHandle);
				}
				return NativeUtility.GetField<int>(this, MethodBase.GetCurrentMethod(), "b");
			}
			set
			{
				if (_wrapState == RegisterState.Wrapped)
				{
					S_b_Impl3802662998(_monoHandle, value);
				}
				else if (_wrapState <= RegisterState.Reflection)
				{
					NativeUtility.SetField(this, MethodBase.GetCurrentMethod(), "b", value);
				}
			}
		}

		[MethodImpl(MethodImplOptions.InternalCall)]
		private static extern int Ctor2142046568(RoadLine self);

		[MethodImpl(MethodImplOptions.InternalCall)]
		private static extern int G_a_Impl3802662998(int self);

		[MethodImpl(MethodImplOptions.InternalCall)]
		private static extern void S_a_Impl3802662998(int self, int value);

		[MethodImpl(MethodImplOptions.InternalCall)]
		private static extern int G_b_Impl3802662998(int self);

		[MethodImpl(MethodImplOptions.InternalCall)]
		private static extern void S_b_Impl3802662998(int self, int value);

		static RoadLine()
		{
			HOST_TYPE = "Config.HomeMapRoad+RoadLine, Assembly-CSharp, Version=0.0.0.0, Culture=neutral, PublicKeyToken=null";
			_wrapState = NativeUtility.RegisterScriptClass(HOST_TYPE, typeof(RoadLine));
		}

		internal RoadLine(IPlaceHolder val)
		{
			_monoHandle = 0;
		}

		public RoadLine()
		{
			if (_wrapState == RegisterState.Wrapped)
			{
				_monoHandle = Ctor2142046568(this);
			}
			else if (_wrapState > RegisterState.Reflection)
			{
				_monoHandle = 0;
			}
			else
			{
				_monoHandle = NativeUtility.CreateInstance(this, typeof(RoadLine));
			}
		}
	}

	private static readonly string HOST_TYPE;

	private static RegisterState _wrapState;

	public List_HomeMapRoad_RoadNode vertexs
	{
		get
		{
			if (_wrapState > RegisterState.Reflection)
			{
				return null;
			}
			if (_wrapState == RegisterState.Wrapped)
			{
				return G_vertexs_Impl3308060409(_monoHandle);
			}
			return NativeUtility.GetField<List_HomeMapRoad_RoadNode>(this, MethodBase.GetCurrentMethod(), "vertexs");
		}
		set
		{
			if (_wrapState == RegisterState.Wrapped)
			{
				S_vertexs_Impl3308060409(_monoHandle, value);
			}
			else if (_wrapState <= RegisterState.Reflection)
			{
				NativeUtility.SetField(this, MethodBase.GetCurrentMethod(), "vertexs", value);
			}
		}
	}

	public List_HomeMapRoad_RoadLine lines
	{
		get
		{
			if (_wrapState > RegisterState.Reflection)
			{
				return null;
			}
			if (_wrapState == RegisterState.Wrapped)
			{
				return G_lines_Impl1587607245(_monoHandle);
			}
			return NativeUtility.GetField<List_HomeMapRoad_RoadLine>(this, MethodBase.GetCurrentMethod(), "lines");
		}
		set
		{
			if (_wrapState == RegisterState.Wrapped)
			{
				S_lines_Impl1587607245(_monoHandle, value);
			}
			else if (_wrapState <= RegisterState.Reflection)
			{
				NativeUtility.SetField(this, MethodBase.GetCurrentMethod(), "lines", value);
			}
		}
	}

	[MethodImpl(MethodImplOptions.InternalCall)]
	private static extern int Ctor2142046568(HomeMapRoad self);

	[MethodImpl(MethodImplOptions.InternalCall)]
	private static extern void M_CollectData1521870915(int self);

	[MethodImpl(MethodImplOptions.InternalCall)]
	private static extern List_HomeMapRoad_RoadNode G_vertexs_Impl3308060409(int self);

	[MethodImpl(MethodImplOptions.InternalCall)]
	private static extern void S_vertexs_Impl3308060409(int self, List_HomeMapRoad_RoadNode value);

	[MethodImpl(MethodImplOptions.InternalCall)]
	private static extern List_HomeMapRoad_RoadLine G_lines_Impl1587607245(int self);

	[MethodImpl(MethodImplOptions.InternalCall)]
	private static extern void S_lines_Impl1587607245(int self, List_HomeMapRoad_RoadLine value);

	static HomeMapRoad()
	{
		HOST_TYPE = "Config.HomeMapRoad, Assembly-CSharp, Version=0.0.0.0, Culture=neutral, PublicKeyToken=null";
		_wrapState = NativeUtility.RegisterScriptClass(HOST_TYPE, typeof(HomeMapRoad));
	}

	internal HomeMapRoad(IPlaceHolder val)
		: base(val)
	{
	}

	public HomeMapRoad()
		: base(null)
	{
		if (_wrapState == RegisterState.Wrapped)
		{
			_monoHandle = Ctor2142046568(this);
		}
		else if (_wrapState > RegisterState.Reflection)
		{
			_monoHandle = 0;
		}
		else
		{
			_monoHandle = NativeUtility.CreateInstance(this, typeof(HomeMapRoad));
		}
	}

	public void CollectData()
	{
		if (_wrapState == RegisterState.Wrapped)
		{
			M_CollectData1521870915(_monoHandle);
		}
		else if (_wrapState <= RegisterState.Reflection)
		{
			object[] args = null;
			NativeUtility.Invoke<object>(this, MethodBase.GetCurrentMethod(), args);
		}
	}
}
