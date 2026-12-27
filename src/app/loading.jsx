export default function Loading() {
    return (<div className="w-full">
      <div className="h-[3px] w-full bg-[#ff9900] animate-pulse"/>
      <div className="max-w-[1400px] mx-auto px-4 py-6">
        <div className="az-card p-6 animate-pulse space-y-4">
          <div className="h-5 w-48 bg-[#f0f2f2]"/>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="h-44 bg-[#f0f2f2]"/>
            <div className="h-44 bg-[#f0f2f2]"/>
            <div className="h-44 bg-[#f0f2f2]"/>
            <div className="h-44 bg-[#f0f2f2]"/>
          </div>
        </div>
      </div>
    </div>);
}
