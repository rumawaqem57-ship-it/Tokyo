// 由脚本从 F:\写卡\photo\背景\新\图床链接.json 生成（含《守境夜行录》32 地点 / 64 图，并保留原 koi 兜底条目）。
// 键格式优先使用「父地点/子地点」，由 locations.ts 的 imagesFor() 精确匹配。
const ROOT = 'https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogA';
const TAIL = 'EAAwIAA3cAAz0E.png';
const ALT_TAIL = 'AQADAgADdwADPQQ.png';

// 每行是昼、夜两个链接。短 ID 默认使用 TAIL，末尾「+」使用 ALT_TAIL。
// 已带扩展名的 ID 只补前缀，完整链接直接使用。
const imageRefs: Record<string, readonly [day: string, night: string]> = {
  "车站/候车区": ["CATJrDjDfkZ7AB0VHw7dbpIabbAzT_gACuBlrG5h2cVQLxIsdk2DWiQ", "CATFrDjDf5kFozfZ9hG7XpBkLaBzKrQACtxlrG5h2cVRdHgXG6kwnCQ"],
  "车站/末班车厢": ["CATZrDjDpOn3MDB1QjfihsfPUXUDmvAACvBlrG5h2cVTHa93rnshRqw", "CATBrDjDf4_6XeekzG2qsaT4SQkSzZgACthlrG5h2cVSZUMGS9peSDQ"],
  "车站/站台": ["CATRrDjDoZq7dY0GUwNa3PM1nhES-mAACuhlrG5h2cVTLfda3tl2dmw", "CATNrDjDkndknhrnBUkX4Qp4FB2bUeAACuRlrG5h2cVRdhxbGNs_iKQ"],
  "废弃疗养院/地下配电室": ["CAThrDjDwadtAoIRMa1ss65jVTmKzEwACvhlrG5h2cVRqnbrF8a8utg", "CATVrDjDpaEQNrqyhNErCJyQOFAhgyQACuxlrG5h2cVSTn1IJR_4fqw"],
  "废弃疗养院/荒废大厅": ["CATprDjD1dKWg-uCZKn_cifq0_5j8tQACwBlrG5h2cVSsSYezhdLYFQ", "CATdrDjDu8iWmLOGd7xDWA2X3p2aB2wACvRlrG5h2cVT2ZpfIM2daBg"],
  "废弃疗养院/旧病房走廊": ["CATxrDjD58voJVHnc-z36QDMj_9ZRSwACwhlrG5h2cVQ9XSU3gxT4nw", "CATlrDjDyvBKYq0Hcn5XU0r1HBlu5PgACvxlrG5h2cVTntOKKtHt25A"],
  "公园/步道": ["CAT5rDjD_TSTraswQmMtrHr3uvM1irwACxBlrG5h2cVT98qcnutVRNw", "CATtrDjD4VaFx7r5vlNrAM-vWSpOTzgACwRlrG5h2cVQr84rs_d_7_A"],
  "公园/湖边": ["CAT9rDjECydzYwV22ntRhhB5lQd7uNgACxRlrG5h2cVTzU54J4jDcdw", "CAT1rDjD9Jv9_S2XNoMdN8cGZ9ZDW_QACwxlrG5h2cVTV6JH88W93yA"],
  "公园/旧神社": ["CAUNrDjEPf7GMlFEgRB-BSknxbpoyqAACyRlrG5h2cVRKiouDC-iJMg", "CAUBrDjEDLs99qXoSQtjMt7WM4GPpfAACxhlrG5h2cVQLsgYqr2bs8g"],
  "公园/长椅": ["CAUFrDjEKpMoZoI4SfAKuvM-dIGsRfgACxxlrG5h2cVRnXGXOMLP1jw", "CAUJrDjELsVKdPXqEzG7edPVCu7NZ2gACyBlrG5h2cVRj-oJSm_-CbQ"],
  "江晚照的公寓/公寓暗巷": ["https://telegraph-image-c54.pages.dev/file/BQACAgUAAyEGAAMBBRAKogACAURrDjEbqXVm_E56ZdbSvHL8f-IPkAACaiYAAph2cVQAAZ9IhDytsoI9BA.png", "CAUVrDjEcr-EqZgNBdwcwUTkAAR0kjXwAAsoZaxuYdnFUBPB3qjSd3MEBAAMCAAN3AAM9BA.png"],
  "江晚照的公寓/客厅": ["CAUhrDjEiB5NdJi5IhG11P6RKU4sFgwACzRlrG5h2cVTkuEaHft8E-A", "CAUZrDjEcFacB91DucUrF-nD_996Y6AACyxlrG5h2cVS9ToQDTiNLBA"],
  "江晚照的公寓/卧室": ["CAUdrDjEhv5pjCCnOIsOsT7VIsE7NJgACzBlrG5h2cVR_jylalBe_tg", "CAUlrDjElD3yckI695adRyP9WwilYcAACzhlrG5h2cVTxVO6nNQXRTw"],
  "界境裂痕/白桔梗花境": ["CAUxrDjEv9R68UGj4PLc--UuTuShLzQAC0RlrG5h2cVROdLre3lfs0A", "CAUprDjEq-EvVTGHZsBM2zR7oUeJmhAACzxlrG5h2cVSSOpihRkJwpg"],
  "界境裂痕/第四站台": ["CAUtrDjEuzH4KhWpVf_1ob1FktNW37AAC0BlrG5h2cVSmezyOHrOstg", "CAU1rDjExka8AAbIxtoYI9sicyyJi0zMAAtIZaxuYdnFUrjcXav4hB1IBAAMCAAN3AAM9BA.png"],
  "界境裂痕/古神雪原": ["CAVFrDjE8tRw8jQ6kTK9cF3uSi9t-egAC1hlrG5h2cVQa1niQNkmPjA", "CAU5rDjE1su9MvrSPbMoAAe0gVGv8DlcAAtMZaxuYdnFUFKOXxSE3tKEBAAMCAAN3AAM9BA.png"],
  "界境裂痕/镜廊回廊": ["CAU9rDjE6UciXJfX_tvVDSd3RVu0OHQAC1BlrG5h2cVQvJjxCQVvh1A", "CAVBrDjE67sokRvaZ9kOYV1ykZRhGkAAC1RlrG5h2cVQUcykyRj--UQ"],
  "界境裂痕/深层裂隙": ["CAVVrDjFHORfgkBEY7owNHM2xDHt1GQAC2hlrG5h2cVSh7rrncpLnJg", "CAVJrDjFAZoUAAUpZyzVT8LzMwEgjwOAAAtcZaxuYdnFUXLEM8dWqyw0BAAMCAAN3AAM9BA.png"],
  "界境裂痕/夜航黑市": ["CAVRrDjFGFGU9_4EkIDVhSV1mg8yVAAPZGWsbmHZxVNNHp9kHqddr+", "CAVNrDjFEPD5cw7BGuVFMkXAakIbCbwAC2BlrG5h2cVR9zo4ShmeUsw"],
  "暮川事务所/二楼厨房": ["CAVZrDjFKUjK_OHh0DZEvg-_OkcUS5QAC2xlrG5h2cVQBVUAW1qQ_VQ", "CAVdrDjFOJIxroQ-vbEArN6kuR7vlxgAC3BlrG5h2cVQDzjjr8xuM6Q"],
  "暮川事务所/二楼客厅": ["CAVhrDjFXAr1Ap49HA1zTwMNpQmr4DwAC3RlrG5h2cVSbPExj6979qQ", "CAVlrDjFYrnLE-KeLOYgJ-qkL6D6ZewAC3hlrG5h2cVRCqPUB9Xn65A"],
  "暮川事务所/二楼林栖房间": ["CAVtrDjFePw2Xem603dRCsXCCLyNzVQAC4BlrG5h2cVRbzpcwnEEcEw", "CAVprDjFYva-oR_ZpEhX43UrmCGoKfAAC3xlrG5h2cVQM2FC2bBz92g"],
  "暮川事务所/二楼主角房间": ["CAV1rDjFiWgTxMa2NpFHFa7_NbbJZBgAC4hlrG5h2cVQIhCsdgvnQ-g", "CAVxrDjFgDE1VMdb_b3oGvUBjLWuq_wAC4RlrG5h2cVQQh9aOBSDH2Q"],
  "暮川事务所/一楼事务所": ["CAWFrDjFrYiFKjaZMToGaMdwi8eTfAwAC5hlrG5h2cVSNCR0pPr-c2g", "CAV5rDjFjbRgq2JzYBhh5oOizAZNO9gAC4xlrG5h2cVSvolRVSLnf9A"],
  "商店街/超市": ["CAV9rDjFo92uD0BMDyHyE8V6hGsiE0wAC5BlrG5h2cVScnqa6I8Xa9g", "CAWBrDjFqiLqpZSE4Z2WA2MGHilo19AAC5RlrG5h2cVQVQp54adfb7w"],
  "商店街/城西旧花店": ["CAWRrDjF0mufxBv_sD5VvfGrIIa31gAAC6RlrG5h2cVSWWkyky4v0aA", "CAWJrDjFuluMgswmRWCGEFFmYn7mSGwAC5xlrG5h2cVQVvkW3kYapOQ"],
  "商店街/街道": ["CAWNrDjF0cV7VyI3nQ5Pj5DyxoWAemwAC6BlrG5h2cVR8m0Qe_csidA", "CAWVrDjF46OJN8AUBqF2eM1CbFFydYAAC6hlrG5h2cVQOHipfqMMS_w"],
  "商店街/小餐馆": ["CAWdrDjF9ewsNARoH_ErBJRVOUDYkJgAC7BlrG5h2cVToMpB1f8LeDw", "CAWZrDjF6U6zU5hb6pzmgkGls8EPGdAAC6xlrG5h2cVQTCn4iOYsOjQ"],
  "商店街/药店": ["CAWhrDjF_SK21hjZCELLMhD0IxamobwAC7RlrG5h2cVRhohBYZt-M4w", "CAWlrDjGBAVorYnJijOYvF1udhzdvLgAC7hlrG5h2cVRbNk5YN6_TAw"],
  "温绫的咖啡馆/吧台": ["CAWtrDjGO3GRdgEALkmVC5gm-CztJdQAC8BlrG5h2cVSylLSDJCEx2Q", "CAWprDjGNq3-WbQAB0LQFwhEYVtyfDukAAu8ZaxuYdnFU71bB6Jt1WXEBAAMCAAN3AAM9BA.png"],
  "温绫的咖啡馆/后厨": ["CAW1rDjGVByJBOuJ3ebK7ZohXH05YdwAC8hlrG5h2cVT6a7Wtkic6ww", "CAWxrDjGUvavVunGu6KUx03zxxOYj2QAC8RlrG5h2cVShU6tSNBun-w"],
  "温绫的咖啡馆/靠窗座位": ["CAW9rDjGfV9sbGKzH6VkSdGPrMaXvFwAC9BlrG5h2cVRwRbBiMW5Row", "CAW5rDjGbr-U9MnQrvqPThD7aWNUIrwAC8xlrG5h2cVRj38JCrp-Y3g"],
  "公寓一室": ["DBmrYem8bk9ktvi6GSJKdYIg59htBAALgFGsbC23IVqw590lOy65L+", "DBWrYek7K4BgqxENprNGdr9lTr7arAALfFGsbC23IVhbXv37tJ0hA+"],
  "便利店": ["DD2rYeqcZqkEYttPeoaq2BX3B2WzCAALpFGsbC23IVjG68MGbJdwh+", "DEGrYeq1JaoCMt7SxJ76xSx98JSEOAALqFGsbC23IVrHzsEiE0N9D+"],
  "喫茶店": ["DB2rYenQ9M5MOPLinQRxAq6Bxy2icAALhFGsbC23IVkyNY8WeCYbi+", "DCGrYen61OCxcCkBX-JxAUpxKuX5lAALiFGsbC23IVnmIk29Zw3ag+"],
  "家庭餐厅": ["DDWrYeprcq5sTMpzRdDAY7txBg1d1AALnFGsbC23IVsBQ8TIzjtxn+", "DDmrYeqDtunsnPh6sU-4cjBRdSdkZAALoFGsbC23IVhDibDdQRMbc+"],
  "教室": ["DCWrYeoTl031DTLdpIgFmYE9RQnDrAALjFGsbC23IVgoum0UOH3kd+", "DCmrYeomeGp6luvT7yGHSaJ4orGMHAALkFGsbC23IVumbQatLsJJb+"],
  "社团活动室": ["DC2rYeo5oMhOj42HGm7gZvIfrpuRbAALlFGsbC23IVhZaGzYa_RZR+", "DDGrYepQjJjuz41ewRYY5JTHgDEX5AALmFGsbC23IVm2SPZDs3jfG+"],
  "教师办公室": ["DE2rYesA9NoxlracvYIqGJ1g8BKFxAALtFGsbC23IVqJBgVqEaFIT+", "DFGrYesbgz_0YsMMprtE-ZsBkH13nAALuFGsbC23IVlrpO01UQwTo+"],
  "研究室": ["DE2rYesA9NoxlracvYIqGJ1g8BKFxAALtFGsbC23IVqJBgVqEaFIT+", "DFGrYesbgz_0YsMMprtE-ZsBkH13nAALuFGsbC23IVlrpO01UQwTo+"],
  "网吧包厢": ["DEWrYerKsTamLXEz1j-gFNKd58PCIAALrFGsbC23IVs9fyfukazny+", "DEmrYerozkjf_6Dbb-dNq44JL2n6GAALsFGsbC23IVtMueQE-clas+"],
  "参道": ["DF2rYetyYS5ASCxk4vrUirLZUCBj1AALxFGsbC23IVoalUjyIx_oE+", "DGGrYeuFIudeXzBOPN-QlUo9yVozfAALyFGsbC23IVqrw829EYrp6+"],
  "本殿": ["DFWrYes64LY76H7Qd_IfLvZbfcd-cAALvFGsbC23IVqmn1LHEVeuG+", "DFmrYetV88c6n3iPtJghEMnybEAAB5gAC8BRrGwttyFbIkvoNGYoVyg"],
};

function imageUrl(ref: string): string {
  if (ref.startsWith('https://')) return ref;
  if (ref.endsWith('.png')) return ROOT + ref;
  return ref.endsWith('+') ? ROOT + ref.slice(0, -1) + ALT_TAIL : ROOT + ref + TAIL;
}

export const LOCATION_IMAGES: Record<string, { day: string; night: string }> = Object.fromEntries(
  Object.entries(imageRefs).map(([key, [day, night]]) => [key, { day: imageUrl(day), night: imageUrl(night) }]),
);
