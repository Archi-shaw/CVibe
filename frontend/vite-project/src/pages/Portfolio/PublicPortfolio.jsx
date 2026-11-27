import React, { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import useFetch from '../../hooks/useFetch';
import { API_PATHS } from '../../components/utils/apiPaths';
import PortfolioView from '../../components/Portfolio/PortfolioView';
import { PageLoader } from '../../components/ui';

const PublicPortfolio = () => {
  const { slug } = useParams();
  const { data, loading, error } = useFetch(API_PATHS.PORTFOLIO.PUBLIC(slug));
  useEffect(() => { if (data) document.title = `${data.displayName} — Portfolio`; }, [data]);
  if (loading) return <PageLoader />;
  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center text-center px-6">
        <h1 className="text-2xl font-bold">Portfolio not found</h1>
        <p className="text-muted mt-2">This portfolio doesn't exist or isn't published.</p>
        <Link to="/" className="btn-primary mt-6">Go to CVibe</Link>
      </div>
    );
  }
  return <PortfolioView p={data} />;
};

export default PublicPortfolio;
