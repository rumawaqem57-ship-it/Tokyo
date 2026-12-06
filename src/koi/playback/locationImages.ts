// 由脚本从 F:\写卡\photo\背景\新\图床链接.json 生成（含《守境夜行录》32 地点 / 64 图，并保留原 koi 兜底条目）。
// 键格式优先使用「父地点/子地点」，由 locations.ts 的 imagesFor() 精确匹配。
export const LOCATION_IMAGES: Record<string, { day: string; night: string }> = {
  "车站/候车区": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACATJrDjDfkZ7AB0VHw7dbpIabbAzT_gACuBlrG5h2cVQLxIsdk2DWiQEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACATFrDjDf5kFozfZ9hG7XpBkLaBzKrQACtxlrG5h2cVRdHgXG6kwnCQEAAwIAA3cAAz0E.png"
  },
  "车站/末班车厢": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACATZrDjDpOn3MDB1QjfihsfPUXUDmvAACvBlrG5h2cVTHa93rnshRqwEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACATBrDjDf4_6XeekzG2qsaT4SQkSzZgACthlrG5h2cVSZUMGS9peSDQEAAwIAA3cAAz0E.png"
  },
  "车站/站台": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACATRrDjDoZq7dY0GUwNa3PM1nhES-mAACuhlrG5h2cVTLfda3tl2dmwEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACATNrDjDkndknhrnBUkX4Qp4FB2bUeAACuRlrG5h2cVRdhxbGNs_iKQEAAwIAA3cAAz0E.png"
  },
  "废弃疗养院/地下配电室": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAThrDjDwadtAoIRMa1ss65jVTmKzEwACvhlrG5h2cVRqnbrF8a8utgEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACATVrDjDpaEQNrqyhNErCJyQOFAhgyQACuxlrG5h2cVSTn1IJR_4fqwEAAwIAA3cAAz0E.png"
  },
  "废弃疗养院/荒废大厅": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACATprDjD1dKWg-uCZKn_cifq0_5j8tQACwBlrG5h2cVSsSYezhdLYFQEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACATdrDjDu8iWmLOGd7xDWA2X3p2aB2wACvRlrG5h2cVT2ZpfIM2daBgEAAwIAA3cAAz0E.png"
  },
  "废弃疗养院/旧病房走廊": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACATxrDjD58voJVHnc-z36QDMj_9ZRSwACwhlrG5h2cVQ9XSU3gxT4nwEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACATlrDjDyvBKYq0Hcn5XU0r1HBlu5PgACvxlrG5h2cVTntOKKtHt25AEAAwIAA3cAAz0E.png"
  },
  "公园/步道": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAT5rDjD_TSTraswQmMtrHr3uvM1irwACxBlrG5h2cVT98qcnutVRNwEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACATtrDjD4VaFx7r5vlNrAM-vWSpOTzgACwRlrG5h2cVQr84rs_d_7_AEAAwIAA3cAAz0E.png"
  },
  "公园/湖边": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAT9rDjECydzYwV22ntRhhB5lQd7uNgACxRlrG5h2cVTzU54J4jDcdwEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAT1rDjD9Jv9_S2XNoMdN8cGZ9ZDW_QACwxlrG5h2cVTV6JH88W93yAEAAwIAA3cAAz0E.png"
  },
  "公园/旧神社": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAUNrDjEPf7GMlFEgRB-BSknxbpoyqAACyRlrG5h2cVRKiouDC-iJMgEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAUBrDjEDLs99qXoSQtjMt7WM4GPpfAACxhlrG5h2cVQLsgYqr2bs8gEAAwIAA3cAAz0E.png"
  },
  "公园/长椅": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAUFrDjEKpMoZoI4SfAKuvM-dIGsRfgACxxlrG5h2cVRnXGXOMLP1jwEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAUJrDjELsVKdPXqEzG7edPVCu7NZ2gACyBlrG5h2cVRj-oJSm_-CbQEAAwIAA3cAAz0E.png"
  },
  "江晚照的公寓/公寓暗巷": {
    "day": "https://telegraph-image-c54.pages.dev/file/BQACAgUAAyEGAAMBBRAKogACAURrDjEbqXVm_E56ZdbSvHL8f-IPkAACaiYAAph2cVQAAZ9IhDytsoI9BA.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAUVrDjEcr-EqZgNBdwcwUTkAAR0kjXwAAsoZaxuYdnFUBPB3qjSd3MEBAAMCAAN3AAM9BA.png"
  },
  "江晚照的公寓/客厅": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAUhrDjEiB5NdJi5IhG11P6RKU4sFgwACzRlrG5h2cVTkuEaHft8E-AEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAUZrDjEcFacB91DucUrF-nD_996Y6AACyxlrG5h2cVS9ToQDTiNLBAEAAwIAA3cAAz0E.png"
  },
  "江晚照的公寓/卧室": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAUdrDjEhv5pjCCnOIsOsT7VIsE7NJgACzBlrG5h2cVR_jylalBe_tgEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAUlrDjElD3yckI695adRyP9WwilYcAACzhlrG5h2cVTxVO6nNQXRTwEAAwIAA3cAAz0E.png"
  },
  "界境裂痕/白桔梗花境": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAUxrDjEv9R68UGj4PLc--UuTuShLzQAC0RlrG5h2cVROdLre3lfs0AEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAUprDjEq-EvVTGHZsBM2zR7oUeJmhAACzxlrG5h2cVSSOpihRkJwpgEAAwIAA3cAAz0E.png"
  },
  "界境裂痕/第四站台": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAUtrDjEuzH4KhWpVf_1ob1FktNW37AAC0BlrG5h2cVSmezyOHrOstgEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAU1rDjExka8AAbIxtoYI9sicyyJi0zMAAtIZaxuYdnFUrjcXav4hB1IBAAMCAAN3AAM9BA.png"
  },
  "界境裂痕/古神雪原": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAVFrDjE8tRw8jQ6kTK9cF3uSi9t-egAC1hlrG5h2cVQa1niQNkmPjAEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAU5rDjE1su9MvrSPbMoAAe0gVGv8DlcAAtMZaxuYdnFUFKOXxSE3tKEBAAMCAAN3AAM9BA.png"
  },
  "界境裂痕/镜廊回廊": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAU9rDjE6UciXJfX_tvVDSd3RVu0OHQAC1BlrG5h2cVQvJjxCQVvh1AEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAVBrDjE67sokRvaZ9kOYV1ykZRhGkAAC1RlrG5h2cVQUcykyRj--UQEAAwIAA3cAAz0E.png"
  },
  "界境裂痕/深层裂隙": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAVVrDjFHORfgkBEY7owNHM2xDHt1GQAC2hlrG5h2cVSh7rrncpLnJgEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAVJrDjFAZoUAAUpZyzVT8LzMwEgjwOAAAtcZaxuYdnFUXLEM8dWqyw0BAAMCAAN3AAM9BA.png"
  },
  "界境裂痕/夜航黑市": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAVRrDjFGFGU9_4EkIDVhSV1mg8yVAAPZGWsbmHZxVNNHp9kHqddrAQADAgADdwADPQQ.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAVNrDjFEPD5cw7BGuVFMkXAakIbCbwAC2BlrG5h2cVR9zo4ShmeUswEAAwIAA3cAAz0E.png"
  },
  "暮川事务所/二楼厨房": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAVZrDjFKUjK_OHh0DZEvg-_OkcUS5QAC2xlrG5h2cVQBVUAW1qQ_VQEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAVdrDjFOJIxroQ-vbEArN6kuR7vlxgAC3BlrG5h2cVQDzjjr8xuM6QEAAwIAA3cAAz0E.png"
  },
  "暮川事务所/二楼客厅": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAVhrDjFXAr1Ap49HA1zTwMNpQmr4DwAC3RlrG5h2cVSbPExj6979qQEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAVlrDjFYrnLE-KeLOYgJ-qkL6D6ZewAC3hlrG5h2cVRCqPUB9Xn65AEAAwIAA3cAAz0E.png"
  },
  "暮川事务所/二楼林栖房间": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAVtrDjFePw2Xem603dRCsXCCLyNzVQAC4BlrG5h2cVRbzpcwnEEcEwEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAVprDjFYva-oR_ZpEhX43UrmCGoKfAAC3xlrG5h2cVQM2FC2bBz92gEAAwIAA3cAAz0E.png"
  },
  "暮川事务所/二楼主角房间": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAV1rDjFiWgTxMa2NpFHFa7_NbbJZBgAC4hlrG5h2cVQIhCsdgvnQ-gEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAVxrDjFgDE1VMdb_b3oGvUBjLWuq_wAC4RlrG5h2cVQQh9aOBSDH2QEAAwIAA3cAAz0E.png"
  },
  "暮川事务所/一楼事务所": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAWFrDjFrYiFKjaZMToGaMdwi8eTfAwAC5hlrG5h2cVSNCR0pPr-c2gEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAV5rDjFjbRgq2JzYBhh5oOizAZNO9gAC4xlrG5h2cVSvolRVSLnf9AEAAwIAA3cAAz0E.png"
  },
  "商店街/超市": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAV9rDjFo92uD0BMDyHyE8V6hGsiE0wAC5BlrG5h2cVScnqa6I8Xa9gEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAWBrDjFqiLqpZSE4Z2WA2MGHilo19AAC5RlrG5h2cVQVQp54adfb7wEAAwIAA3cAAz0E.png"
  },
  "商店街/城西旧花店": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAWRrDjF0mufxBv_sD5VvfGrIIa31gAAC6RlrG5h2cVSWWkyky4v0aAEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAWJrDjFuluMgswmRWCGEFFmYn7mSGwAC5xlrG5h2cVQVvkW3kYapOQEAAwIAA3cAAz0E.png"
  },
  "商店街/街道": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAWNrDjF0cV7VyI3nQ5Pj5DyxoWAemwAC6BlrG5h2cVR8m0Qe_csidAEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAWVrDjF46OJN8AUBqF2eM1CbFFydYAAC6hlrG5h2cVQOHipfqMMS_wEAAwIAA3cAAz0E.png"
  },
  "商店街/小餐馆": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAWdrDjF9ewsNARoH_ErBJRVOUDYkJgAC7BlrG5h2cVToMpB1f8LeDwEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAWZrDjF6U6zU5hb6pzmgkGls8EPGdAAC6xlrG5h2cVQTCn4iOYsOjQEAAwIAA3cAAz0E.png"
  },
  "商店街/药店": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAWhrDjF_SK21hjZCELLMhD0IxamobwAC7RlrG5h2cVRhohBYZt-M4wEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAWlrDjGBAVorYnJijOYvF1udhzdvLgAC7hlrG5h2cVRbNk5YN6_TAwEAAwIAA3cAAz0E.png"
  },
  "温绫的咖啡馆/吧台": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAWtrDjGO3GRdgEALkmVC5gm-CztJdQAC8BlrG5h2cVSylLSDJCEx2QEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAWprDjGNq3-WbQAB0LQFwhEYVtyfDukAAu8ZaxuYdnFU71bB6Jt1WXEBAAMCAAN3AAM9BA.png"
  },
  "温绫的咖啡馆/后厨": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAW1rDjGVByJBOuJ3ebK7ZohXH05YdwAC8hlrG5h2cVT6a7Wtkic6wwEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAWxrDjGUvavVunGu6KUx03zxxOYj2QAC8RlrG5h2cVShU6tSNBun-wEAAwIAA3cAAz0E.png"
  },
  "温绫的咖啡馆/靠窗座位": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAW9rDjGfV9sbGKzH6VkSdGPrMaXvFwAC9BlrG5h2cVRwRbBiMW5RowEAAwIAA3cAAz0E.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAW5rDjGbr-U9MnQrvqPThD7aWNUIrwAC8xlrG5h2cVRj38JCrp-Y3gEAAwIAA3cAAz0E.png"
  },
  "公寓一室": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADBmrYem8bk9ktvi6GSJKdYIg59htBAALgFGsbC23IVqw590lOy65LAQADAgADdwADPQQ.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADBWrYek7K4BgqxENprNGdr9lTr7arAALfFGsbC23IVhbXv37tJ0hAAQADAgADdwADPQQ.png"
  },
  "便利店": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADD2rYeqcZqkEYttPeoaq2BX3B2WzCAALpFGsbC23IVjG68MGbJdwhAQADAgADdwADPQQ.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADEGrYeq1JaoCMt7SxJ76xSx98JSEOAALqFGsbC23IVrHzsEiE0N9DAQADAgADdwADPQQ.png"
  },
  "喫茶店": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADB2rYenQ9M5MOPLinQRxAq6Bxy2icAALhFGsbC23IVkyNY8WeCYbiAQADAgADdwADPQQ.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADCGrYen61OCxcCkBX-JxAUpxKuX5lAALiFGsbC23IVnmIk29Zw3agAQADAgADdwADPQQ.png"
  },
  "家庭餐厅": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADDWrYeprcq5sTMpzRdDAY7txBg1d1AALnFGsbC23IVsBQ8TIzjtxnAQADAgADdwADPQQ.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADDmrYeqDtunsnPh6sU-4cjBRdSdkZAALoFGsbC23IVhDibDdQRMbcAQADAgADdwADPQQ.png"
  },
  "教室": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADCWrYeoTl031DTLdpIgFmYE9RQnDrAALjFGsbC23IVgoum0UOH3kdAQADAgADdwADPQQ.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADCmrYeomeGp6luvT7yGHSaJ4orGMHAALkFGsbC23IVumbQatLsJJbAQADAgADdwADPQQ.png"
  },
  "社团活动室": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADC2rYeo5oMhOj42HGm7gZvIfrpuRbAALlFGsbC23IVhZaGzYa_RZRAQADAgADdwADPQQ.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADDGrYepQjJjuz41ewRYY5JTHgDEX5AALmFGsbC23IVm2SPZDs3jfGAQADAgADdwADPQQ.png"
  },
  "教师办公室": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADE2rYesA9NoxlracvYIqGJ1g8BKFxAALtFGsbC23IVqJBgVqEaFITAQADAgADdwADPQQ.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADFGrYesbgz_0YsMMprtE-ZsBkH13nAALuFGsbC23IVlrpO01UQwToAQADAgADdwADPQQ.png"
  },
  "研究室": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADE2rYesA9NoxlracvYIqGJ1g8BKFxAALtFGsbC23IVqJBgVqEaFITAQADAgADdwADPQQ.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADFGrYesbgz_0YsMMprtE-ZsBkH13nAALuFGsbC23IVlrpO01UQwToAQADAgADdwADPQQ.png"
  },
  "网吧包厢": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADEWrYerKsTamLXEz1j-gFNKd58PCIAALrFGsbC23IVs9fyfukaznyAQADAgADdwADPQQ.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADEmrYerozkjf_6Dbb-dNq44JL2n6GAALsFGsbC23IVtMueQE-clasAQADAgADdwADPQQ.png"
  },
  "参道": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADF2rYetyYS5ASCxk4vrUirLZUCBj1AALxFGsbC23IVoalUjyIx_oEAQADAgADdwADPQQ.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADGGrYeuFIudeXzBOPN-QlUo9yVozfAALyFGsbC23IVqrw829EYrp6AQADAgADdwADPQQ.png"
  },
  "本殿": {
    "day": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADFWrYes64LY76H7Qd_IfLvZbfcd-cAALvFGsbC23IVqmn1LHEVeuGAQADAgADdwADPQQ.png",
    "night": "https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogADFmrYetV88c6n3iPtJghEMnybEAAB5gAC8BRrGwttyFbIkvoNGYoVygEAAwIAA3cAAz0E.png"
  }
};
