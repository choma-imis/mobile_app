jest.mock('../src/axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
}));

const NOW = 1_800_000_000_000;
const wmsResponse = expSeconds => ({
  data: { baseUrl: 'http://x/', data: { buildings: `wms?exp=${expSeconds}&sig=a` } },
});

const load = () => {
  jest.resetModules();
  const client = require('../src/axios').default;
  client.get.mockReset();
  return {
    client,
    building: require('../src/service/building_service'),
    supervisor: require('../src/service/supervisor_service'),
  };
};

describe('WMS link cache', () => {
  beforeEach(() => jest.spyOn(Date, 'now').mockReturnValue(NOW));
  afterEach(() => jest.restoreAllMocks());

  test('reuses a signed link while it is valid', async () => {
    const { client, building } = load();
    client.get.mockResolvedValue(wmsResponse(NOW / 1000 + 43200));
    await building.getBuildingWmslink();
    await building.getBuildingWmslink();
    expect(client.get).toHaveBeenCalledTimes(1);
  });

  test('fetches a new link when the signature is about to expire', async () => {
    const { client, building } = load();
    client.get.mockResolvedValue(wmsResponse(NOW / 1000 + 60));
    await building.getBuildingWmslink();
    await building.getBuildingWmslink();
    expect(client.get).toHaveBeenCalledTimes(2);
  });

  test('does not cache failures', async () => {
    const { client, building } = load();
    client.get
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(wmsResponse(NOW / 1000 + 43200));
    await expect(building.getBuildingWmslink()).rejects.toThrow('offline');
    await expect(building.getBuildingWmslink()).resolves.toBeDefined();
  });
});

describe('emptying applications', () => {
  test('loads every page, so ANF applications past the first page are listed', async () => {
    const { client, supervisor } = load();
    client.get.mockImplementation((_url, { params }) =>
      Promise.resolve({
        data: {
          success: true,
          data: {
            applications: [{ id: params.page, is_anf: params.page === 2 }],
            pagination: { current_page: params.page, last_page: 2 },
          },
        },
      }),
    );
    const list = await supervisor.getAllEmptyingApplications();
    expect(list.map(a => a.id)).toEqual([1, 2]);
    expect(list[1].is_anf).toBe(true);
  });

  test('removes applications repeated across pages', async () => {
    const { client, supervisor } = load();
    client.get.mockResolvedValue({
      data: {
        success: true,
        data: {
          applications: [{ id: 5 }],
          pagination: { current_page: 1, last_page: 2 },
        },
      },
    });
    const list = await supervisor.getAllEmptyingApplications();
    expect(list).toHaveLength(1);
  });
});
