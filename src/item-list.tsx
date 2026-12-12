import type { ItemList, Item } from './item-list-type'

/**
 * Categories for the item list.
 * - New releases
 * - Back catalog
 * - Stickers
 * - Others
 */
export const itemList: ItemList = {
  newReleases: [
    {
      itemType: 'book',
      name: '漫画本 4',
      imageUrl: '/images/item-list/book-07.jpg',
      bookType: 'manga',
      colorType: 'monochrome',
      availability: {
        venue: 'available',
        onlinePhysical: 'preparing',
        onlineDigital: 'preparing',
      },
      price: '500yen',
    },
  ],
  backCatalog: [
    {
      itemType: 'book',
      name: '漫画本 1',
      imageUrl: '/images/item-list/book-01.jpg',
      links: {
        website: '/books/01',
        onlinePhysical: ['https://ponponcreamsoda.booth.pm/items/5347449'],
        onlineDigital: ['https://ponponcreamsoda.booth.pm/items/5893999'],
      },
      bookType: 'manga',
      colorType: 'monochrome',
      availability: {
        venue: 'unavailable',
        onlinePhysical: 'unavailable',
        onlineDigital: 'available',
      },
      price: '500yen',
    },
    {
      itemType: 'book',
      name: 'イラスト本 1',
      imageUrl: '/images/item-list/book-02.jpg',
      links: {
        website: '/books/02',
        onlinePhysical: ['https://ponponcreamsoda.booth.pm/items/5347486'],
      },
      bookType: 'illustration',
      colorType: 'fullColor',
      availability: {
        venue: 'available',
        onlinePhysical: 'available',
        onlineDigital: 'notApplicable',
      },
      price: '600yen',
    },
    {
      itemType: 'book',
      name: '漫画本 2',
      imageUrl: '/images/item-list/book-03.jpg',
      links: {
        website: '/books/03',
        onlinePhysical: ['https://ponponcreamsoda.booth.pm/items/5347672'],
        onlineDigital: ['https://ponponcreamsoda.booth.pm/items/5894079'],
      },
      bookType: 'manga',
      colorType: 'monochrome',
      availability: {
        venue: 'available',
        onlinePhysical: 'available',
        onlineDigital: 'available',
      },
      price: '500yen',
    },
    {
      itemType: 'book',
      name: 'イラスト本 2',
      imageUrl: '/images/item-list/book-04.jpg',
      links: {
        website: '/books/04',
        onlinePhysical: ['https://ponponcreamsoda.booth.pm/items/5781200'],
      },
      bookType: 'illustration',
      colorType: 'fullColor',
      availability: {
        venue: 'available',
        onlinePhysical: 'available',
        onlineDigital: 'notApplicable',
      },
      price: '600yen',
    },
    {
      itemType: 'book',
      name: '漫画本 3',
      imageUrl: '/images/item-list/book-05.jpg',
      links: {
        website: '/books/05',
        onlinePhysical: ['https://ponponcreamsoda.booth.pm/items/7170959'],
      },
      bookType: 'manga',
      colorType: 'monochrome',
      availability: {
        venue: 'available',
        onlinePhysical: 'available',
        onlineDigital: 'preparing',
      },
      price: '500yen',
    },
    {
      itemType: 'group',
      name: 'イラスト本 3 - 3冊セット（クリアファイル付き）',
      description: (
        <div>
          <p style={{ margin: 0 }}>『Now』『embalm』『A SONG RUNS THROUGH WORLD』</p>
          <p style={{ margin: '0.5rem 0 0 0' }}>3冊セットでの購入で、特典としてクリアファイルが付きます。</p>
        </div>
      ),
      imageUrls: ['/images/item-list/clear-folder-01-b.png', '/images/item-list/clear-folder-01-f.png'],
      availability: {
        venue: 'available',
        onlinePhysical: 'available',
        onlineDigital: 'notApplicable',
      },
      links: {
        onlinePhysical: ['https://ponponcreamsoda.booth.pm/items/7731978'],
      },
      items: [
        {
          itemType: 'book',
          name: 'Now',
          imageUrl: '/images/item-list/book-06-1.jpg',
          links: {
            onlinePhysical: ['https://ponponcreamsoda.booth.pm/items/7732114'],
          },
          bookType: 'illustration',
          colorType: 'fullColor',
          availability: {
            venue: 'available',
            onlinePhysical: 'available',
            onlineDigital: 'notApplicable',
          },
          price: '400yen',
        },
        {
          itemType: 'book',
          name: 'embalm',
          imageUrl: '/images/item-list/book-06-2.jpg',
          links: {
            onlinePhysical: ['https://ponponcreamsoda.booth.pm/items/7732119'],
          },
          bookType: 'illustration',
          colorType: 'fullColor',
          availability: {
            venue: 'available',
            onlinePhysical: 'available',
            onlineDigital: 'notApplicable',
          },
          price: '400yen',
        },
        {
          itemType: 'book',
          name: 'A SONG RUNS THROUGH WORLD',
          imageUrl: '/images/item-list/book-06-3.jpg',
          links: {
            onlinePhysical: ['https://ponponcreamsoda.booth.pm/items/7732094'],
          },
          bookType: 'illustration',
          colorType: 'fullColor',
          availability: {
            venue: 'available',
            onlinePhysical: 'available',
            onlineDigital: 'notApplicable',
          },
          price: '400yen',
        },
      ],
    },
  ],
  stickers: [
    {
      itemType: 'sticker',
      imageUrl: '/images/item-list/sticker-r1.png',
      availability: {
        venue: 'available',
      },
      price: '200yen',
    },
    {
      itemType: 'sticker',
      imageUrl: '/images/item-list/sticker-r2.png',
      availability: {
        venue: 'available',
      },
      price: '200yen',
    },
    {
      itemType: 'sticker',
      imageUrl: '/images/item-list/sticker-d1.png',
      availability: {
        venue: 'available',
      },
      price: '200yen',
    },
    {
      itemType: 'sticker',
      imageUrl: '/images/item-list/sticker-d2.png',
      availability: {
        venue: 'available',
      },
      price: '200yen',
    },
    {
      itemType: 'sticker',
      imageUrl: '/images/item-list/sticker-t1.png',
      availability: {
        venue: 'available',
      },
      price: '200yen',
    },
    {
      itemType: 'sticker',
      imageUrl: '/images/item-list/sticker-t2.png',
      availability: {
        venue: 'available',
      },
      price: '200yen',
    },
  ],
  others: [
    {
      itemType: 'other',
      name: '缶バッヂ',
    },
    {
      itemType: 'other',
      name: 'シール',
    },
  ],
}

// Sample data flag - set to true to include sample items
const includeSample = false

// Sample data definitions
const sampleNewRelease1: Item = {
  itemType: 'book',
  name: 'Sample Book 1',
  imageUrl: '/images/item-list/sample-01.jpg',
  bookType: 'illustration',
  colorType: 'fullColor',
  availability: {
    venue: 'available',
    onlinePhysical: 'available',
    onlineDigital: 'notApplicable',
  },
  price: '500yen',
}

const sampleNewRelease2: Item = {
  itemType: 'book',
  name: 'Sample Book 2',
  imageUrl: '/images/item-list/sample-02.jpg',
  bookType: 'manga',
  colorType: 'monochrome',
  availability: {
    venue: 'available',
    onlinePhysical: 'preparing',
    onlineDigital: 'available',
  },
  price: '600yen',
}

const sampleNewRelease3: Item = {
  itemType: 'book',
  name: 'Sample Book 3',
  imageUrl: '/images/item-list/sample-03.jpg',
  bookType: 'illustration',
  colorType: 'fullColor',
  availability: {
    venue: 'available',
    onlinePhysical: 'available',
    onlineDigital: 'notApplicable',
  },
  price: '400yen',
}

const sampleBackCatalogGroup: Item = {
  itemType: 'group',
  name: 'Sample Group - 3冊セット',
  description: (
    <div>
      <p style={{ margin: 0 }}>『Sample A』『Sample B』『Sample C』</p>
      <p style={{ margin: '0.5rem 0 0 0' }}>3冊セットでの購入で、特典としてクリアファイルが付きます。</p>
    </div>
  ),
  imageUrls: ['/images/item-list/clear-folder-01-b.svg', '/images/item-list/clear-folder-01-f.svg'],
  items: [
    {
      itemType: 'book',
      name: 'Sample A',
      imageUrl: '/images/item-list/book-06-1.jpg',
      bookType: 'illustration',
      colorType: 'fullColor',
      availability: {
        venue: 'available',
        onlinePhysical: 'available',
        onlineDigital: 'notApplicable',
      },
      price: '400yen',
    },
    {
      itemType: 'book',
      name: 'Sample B',
      imageUrl: '/images/item-list/book-06-2.jpg',
      bookType: 'manga',
      colorType: 'monochrome',
      availability: {
        venue: 'available',
        onlinePhysical: 'available',
        onlineDigital: 'available',
      },
      price: '400yen',
    },
    {
      itemType: 'book',
      name: 'Sample C',
      imageUrl: '/images/item-list/book-06-3.jpg',
      bookType: 'illustration',
      colorType: 'fullColor',
      availability: {
        venue: 'available',
        onlinePhysical: 'preparing',
        onlineDigital: 'notApplicable',
      },
      price: '400yen',
    },
  ],
}

// Add sample data if flag is enabled
if (includeSample) {
  itemList.newReleases.push(sampleNewRelease1)
  itemList.newReleases.push(sampleNewRelease2)
  itemList.newReleases.push(sampleNewRelease3)
  itemList.backCatalog.push(sampleBackCatalogGroup)
}
