using Host_UnityEngine;
using topHero.Protocol.Structure;

namespace HomeMap;

public class DiyDecorateEntity : BaseDiyBuildEntity, IClickable
{
	public override void DoAddFixedComp(long id, int metaId, Vector2Int pos)
	{
		base.DoAddFixedComp(id, metaId, pos);
	}

	protected override DiyBuildType GetItemType()
	{
		return DiyBuildType.Decorate;
	}

	protected override Vector2Int GetSize(int metaId)
	{
		return CityCellUtil.GetDiyMetaCCSize(metaId);
	}

	protected override DiyAvatarComponent AddAvatarComp()
	{
		return DiyAvatarComponent.AddComponent(this, CityCellUtil.CityCellToWorldPos(diyDataComp.anchorX, diyDataComp.anchorY), diyDataComp.diyMetaData, (Transform a) =>
		{
			LoadedAvatarCallback(a, diyDataComp.id);
		});
	}

	protected override void LoadedAvatarCallback(Transform trans, long id)
	{
		PsDecorationInfo psDecorationInfo = TBaseProxy<DiyBuildProxy>.instance.GetPsDecorationInfo(id);
		if (psDecorationInfo != null && TBaseProxy<DiyBuildProxy>.instance.IsBubbleShow(id))
		{
			bool flag = TBaseProxy<DiyBuildProxy>.instance.CheckIsShowCanReveive(id);
			bool flag2 = TBaseProxy<DiyBuildProxy>.instance.CheckIsShowActivityEntrance(psDecorationInfo, out var _);
			bool isshow = flag | flag2;
			TurnInDiyBubbleComponent.AddComponent(this, trans, id, psDecorationInfo.MetaId, isshow);
		}
	}

	public override void CheckBubble(Transform trans, long id)
	{
		PsDecorationInfo psDecorationInfo = TBaseProxy<DiyBuildProxy>.instance.GetPsDecorationInfo(id);
		if (psDecorationInfo != null && TBaseProxy<DiyBuildProxy>.instance.IsBubbleShow(id))
		{
			bool flag = TBaseProxy<DiyBuildProxy>.instance.CheckIsShowCanReveive(id);
			bool flag2 = TBaseProxy<DiyBuildProxy>.instance.CheckIsShowActivityEntrance(psDecorationInfo, out var _);
			bool isshow = flag | flag2;
			TurnInDiyBubbleComponent.AddComponent(this, trans, id, psDecorationInfo.MetaId, isshow);
		}
	}
}
