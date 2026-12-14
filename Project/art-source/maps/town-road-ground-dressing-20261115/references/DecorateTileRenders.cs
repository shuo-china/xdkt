using System.Collections.Generic;
using Host;
using Host_UnityEngine;

public class DecorateTileRenders : AbstractTileRenderer
{
	private DecorationMapData _mapData;

	private Dictionary<Vector2Int, IAsyncResourceRequest> _requests = new Dictionary<Vector2Int, IAsyncResourceRequest>();

	public void Init(DecorationMapData mapData)
	{
		_mapData = mapData;
	}

	public override List<TileInfo> GetAllTiles()
	{
		if (_tileInfos.Count > 0)
		{
			return _tileInfos;
		}
		if (_mapData == null)
		{
			return _tileInfos;
		}
		foreach (DecorationTile tile in _mapData.tiles)
		{
			_tileInfos.Add(new TileInfo
			{
				TileId = tile.tileId,
				X = tile.x,
				Y = tile.y
			});
		}
		return _tileInfos;
	}

	public override void ShowTile(Vector2Int tiledPos, uint tileId, Transform parent, long uid = 0L)
	{
		if (_activeTiles.ContainsKey(tiledPos))
		{
			return;
		}
		if (_activeTiles.TryGetValue(tiledPos, out var value))
		{
			((DecorateItemSkin)value).RefreshItem(tileId);
		}
		else if (!_requests.ContainsKey(tiledPos))
		{
			IAsyncResourceRequest value2 = DecorateItemSkin.CreateDecorateItemSkin(tiledPos, parent, (BaseScriptView skin) =>
			{
				((DecorateItemSkin)skin).RefreshItem(tileId);
				_activeTiles.Add(tiledPos, skin);
				_requests[tiledPos]?.Dispose();
				_requests.Remove(tiledPos);
			});
			_requests.Add(tiledPos, value2);
		}
	}

	public override void HideTile(Vector2Int tiledPos)
	{
		if (_activeTiles.TryGetValue(tiledPos, out var value))
		{
			((DecorateItemSkin)value).Dispose();
			_activeTiles.Remove(tiledPos);
		}
		if (_requests.TryGetValue(tiledPos, out var value2))
		{
			value2.Dispose();
			_requests.Remove(tiledPos);
		}
	}

	public override void Dispose()
	{
		foreach (DecorateItemSkin value in _activeTiles.Values)
		{
			value.Dispose();
		}
		_activeTiles.Clear();
		foreach (IAsyncResourceRequest value2 in _requests.Values)
		{
			value2.Dispose();
		}
		_requests.Clear();
	}
}
